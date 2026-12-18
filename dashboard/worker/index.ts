/// <reference types="@cloudflare/workers-types" />

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ACCESS_CODE: string;
  SESSION_SECRET: string;
}

const SITE_ORIGINS = ["https://goedkopetruitjes.com", "https://www.goedkopetruitjes.com"];
const COOKIE = "gts_sessie";
const SESSION_DAYS = 14;
const enc = new TextEncoder();

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
const fail = (message: string, status = 400) => json({ fout: message }, status);

/* ------------------------------------------------------------------ sessie */

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
}

function safeEqual(a: string, b: string) {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

async function makeToken(env: Env, naam: string) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const body = `${encodeURIComponent(naam)}.${exp}`;
  return `${body}.${await hmac(env.SESSION_SECRET, body)}`;
}

async function readSession(req: Request, env: Env): Promise<{ naam: string } | null> {
  const cookie = req.headers.get("cookie") ?? "";
  const token = cookie.split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
  if (!token) return null;
  const [naam, exp, sig] = token.split(".");
  if (!naam || !exp || !sig) return null;
  if (!safeEqual(sig, await hmac(env.SESSION_SECRET, `${naam}.${exp}`))) return null;
  if (Number(exp) < Date.now()) return null;
  return { naam: decodeURIComponent(naam) };
}

const cookieHeader = (value: string, maxAge: number, secure: boolean) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

/* ------------------------------------------------------------------ helpers */

const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const int = (v: unknown) => Math.trunc(num(v));

const PAYMENTS = ["Contant", "Pin", "Overschrijving", "Mope"];

type SaleInput = { item_id: number; aantal: number; prijs?: number | null };

/** Legt een verkoop vast en boekt de voorraad af. Gebruikt door de kassa en door afgeronde bestellingen. */
async function createSale(env: Env, door: string, regelsIn: SaleInput[], betaalIn: string | undefined, klantNaam?: string | null, telefoon?: string | null):
  Promise<{ ok: true; id: number; totaal: number; winst: number } | { ok: false; fout: string }> {
  const regels = regelsIn.map((r) => ({ item_id: int(r.item_id), aantal: int(r.aantal), prijs: r.prijs == null ? null : Math.max(0, num(r.prijs)) }));
  if (!regels.length || regels.some((r) => r.aantal < 1 || !r.item_id)) return { ok: false, fout: "De bon is leeg." };
  const betaalwijze = PAYMENTS.includes(betaalIn ?? "") ? betaalIn! : "Contant";

  const ids = [...new Set(regels.map((r) => r.item_id))];
  const { results: items } = await env.DB.prepare(`SELECT * FROM items WHERE actief = 1 AND id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .all<{ id: number; voorraad: number; verkoop: number; inkoop: number; model: string; kleur: string; maat: string }>();
  const byId = new Map(items.map((i) => [i.id, i]));

  const need = new Map<number, number>();
  for (const r of regels) need.set(r.item_id, (need.get(r.item_id) ?? 0) + r.aantal);
  for (const [id, aantal] of need) {
    const it = byId.get(id);
    if (!it) return { ok: false, fout: "Een artikel op de bon bestaat niet meer." };
    if (it.voorraad < aantal) return { ok: false, fout: `Te weinig voorraad: ${it.model} ${it.kleur} ${it.maat} (nog ${it.voorraad}, nodig ${aantal}).` };
  }

  let totaal = 0, winst = 0;
  const lines = regels.map((r) => {
    const it = byId.get(r.item_id)!;
    const prijs = r.prijs ?? it.verkoop;
    totaal += prijs * r.aantal;
    winst += (prijs - it.inkoop) * r.aantal;
    return { ...r, prijs, inkoop: it.inkoop };
  });

  const saleRes = await env.DB.prepare("INSERT INTO sales (betaalwijze, totaal, winst, klant_naam, telefoon, verkoper) VALUES (?,?,?,?,?,?)")
    .bind(betaalwijze, totaal, winst, str(klantNaam) || null, str(telefoon, 30) || null, door)
    .run();
  const saleId = saleRes.meta.last_row_id as number;
  await env.DB.batch(
    lines.flatMap((l) => [
      env.DB.prepare("INSERT INTO sale_lines (sale_id, item_id, aantal, prijs, inkoop) VALUES (?,?,?,?,?)").bind(saleId, l.item_id, l.aantal, l.prijs, l.inkoop),
      env.DB.prepare("UPDATE items SET voorraad = voorraad - ? WHERE id = ?").bind(l.aantal, l.item_id),
      env.DB.prepare("INSERT INTO movements (item_id, delta, reden, door) VALUES (?,?,?,?)").bind(l.item_id, -l.aantal, `Verkoop #${saleId}`, door),
    ]),
  );
  return { ok: true, id: saleId, totaal, winst };
}

async function listOrders(env: Env) {
  const { results: orders } = await env.DB.prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 500").all<{ id: number }>();
  if (!orders.length) return [];
  const minId = orders[orders.length - 1].id;
  const { results: lines } = await env.DB.prepare(
    "SELECT l.*, i.model, i.kleur, i.maat, i.klant, i.voorraad FROM order_lines l JOIN items i ON i.id = l.item_id WHERE l.order_id >= ?",
  ).bind(minId).all<{ order_id: number }>();
  const by = new Map<number, unknown[]>();
  for (const l of lines) by.set(l.order_id, [...(by.get(l.order_id) ?? []), l]);
  return orders.map((o) => ({ ...o, regels: by.get(o.id) ?? [] }));
}

/** Eerste factuurnummer dat het dashboard uitgeeft: GTSNV2026-0938 was de laatste die handmatig is gemaakt. */
const FIRST_INVOICE = 939;

async function listInvoices(env: Env) {
  const { results: invoices } = await env.DB.prepare("SELECT * FROM invoices ORDER BY nummer DESC LIMIT 500").all<{ id: number }>();
  const volgend = ((await env.DB.prepare("SELECT MAX(nummer) AS m FROM invoices").first<{ m: number | null }>())?.m ?? FIRST_INVOICE - 1) + 1;
  if (!invoices.length) return { facturen: [], volgend };
  const minId = Math.min(...invoices.map((i) => i.id));
  const { results: lines } = await env.DB.prepare("SELECT * FROM invoice_lines WHERE invoice_id >= ? ORDER BY id").bind(minId).all<{ invoice_id: number }>();
  const by = new Map<number, unknown[]>();
  for (const l of lines) by.set(l.invoice_id, [...(by.get(l.invoice_id) ?? []), l]);
  return { facturen: invoices.map((i) => ({ ...i, regels: by.get(i.id) ?? [] })), volgend };
}

async function listItems(env: Env) {
  const { results } = await env.DB.prepare("SELECT * FROM items WHERE actief = 1 ORDER BY klant, model, kleur, maat").all();
  return results;
}

async function listSales(env: Env, limit: number) {
  const { results: sales } = await env.DB.prepare("SELECT * FROM sales ORDER BY id DESC LIMIT ?").bind(limit).all<{ id: number }>();
  if (!sales.length) return [];
  const minId = sales[sales.length - 1].id;
  const { results: lines } = await env.DB.prepare(
    `SELECT l.*, i.model, i.kleur, i.maat, i.klant FROM sale_lines l JOIN items i ON i.id = l.item_id WHERE l.sale_id >= ?`,
  )
    .bind(minId)
    .all<{ sale_id: number }>();
  const bySale = new Map<number, unknown[]>();
  for (const l of lines) bySale.set(l.sale_id, [...(bySale.get(l.sale_id) ?? []), l]);
  return sales.map((s) => ({ ...s, regels: bySale.get(s.id) ?? [] }));
}

/* ------------------------------------------------------------------ routes */

async function handle(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;
  const method = req.method;
  const secure = url.protocol === "https:";

  if (path === "/api/aanvraag" && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (str(b._honey, 200)) return json({ ok: true }); // bot: doe alsof het gelukt is
    const naam = str(b.naam, 80), email = str(b.email, 120), app = str(b.appnummer, 30), vraag = str(b.vraag, 2000);
    if (naam.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !/^\+?\d{7,15}$/.test(app.replace(/[\s\-().]/g, "")) || vraag.length < 10)
      return fail("Controleer de ingevulde gegevens.");
    const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM aanvragen WHERE created_at > datetime('now','-1 hour')").first<{ n: number }>())!;
    if (n >= 30) return fail("Te veel aanvragen, probeer het later opnieuw.", 429);
    await env.DB.prepare("INSERT INTO aanvragen (naam, email, appnummer, vraag) VALUES (?,?,?,?)").bind(naam, email, app, vraag).run();
    return json({ ok: true }, 201);
  }

  if (path === "/api/login" && method === "POST") {
    const body = (await req.json().catch(() => ({}))) as { code?: string; naam?: string };
    const naam = str(body.naam, 40);
    if (!naam) return fail("Vul je naam in.");
    if (!env.ACCESS_CODE || !safeEqual(str(body.code, 100), env.ACCESS_CODE)) {
      await new Promise((r) => setTimeout(r, 700));
      return fail("Die toegangscode klopt niet.", 401);
    }
    const token = await makeToken(env, naam);
    return json({ naam }, 200, { "set-cookie": cookieHeader(token, SESSION_DAYS * 86400, secure) });
  }
  if (path === "/api/logout" && method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0, secure) });
  }

  const sessie = await readSession(req, env);
  if (!sessie) return fail("Niet ingelogd.", 401);

  if (path === "/api/me") return json(sessie);

  if (path === "/api/aanvragen" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM aanvragen ORDER BY afgehandeld, id DESC LIMIT 500").all();
    return json(results);
  }
  const aanvMatch = path.match(/^\/api\/aanvragen\/(\d+)$/);
  if (aanvMatch && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as { afgehandeld?: boolean };
    await env.DB.prepare("UPDATE aanvragen SET afgehandeld = ? WHERE id = ?").bind(b.afgehandeld ? 1 : 0, Number(aanvMatch[1])).run();
    return json({ ok: true });
  }

  if (path === "/api/items" && method === "GET") return json(await listItems(env));

  if (path === "/api/items" && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const model = str(b.model), kleur = str(b.kleur), maat = str(b.maat, 20);
    if (!model || !kleur || !maat) return fail("Model, kleur en maat zijn verplicht.");
    const voorraad = Math.max(0, int(b.voorraad));
    const res = await env.DB.prepare(
      "INSERT INTO items (model, kleur, maat, klant, inkoop, verkoop, voorraad, minimum) VALUES (?,?,?,?,?,?,?,?)",
    )
      .bind(model, kleur, maat, str(b.klant) || "Algemeen", Math.max(0, num(b.inkoop)), Math.max(0, num(b.verkoop)), voorraad, Math.max(0, int(b.minimum ?? 5)))
      .run();
    const id = res.meta.last_row_id;
    if (voorraad) await env.DB.prepare("INSERT INTO movements (item_id, delta, reden, door) VALUES (?,?,?,?)").bind(id, voorraad, "Beginvoorraad", sessie.naam).run();
    return json({ id }, 201);
  }

  const itemMatch = path.match(/^\/api\/items\/(\d+)(\/adjust)?$/);
  if (itemMatch) {
    const id = Number(itemMatch[1]);
    if (itemMatch[2] && method === "POST") {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const delta = int(b.delta);
      if (!delta) return fail("Geef een aantal op.");
      const row = await env.DB.prepare("SELECT voorraad FROM items WHERE id = ? AND actief = 1").bind(id).first<{ voorraad: number }>();
      if (!row) return fail("Artikel niet gevonden.", 404);
      if (row.voorraad + delta < 0) return fail("Zoveel staan er niet op voorraad.");
      await env.DB.batch([
        env.DB.prepare("UPDATE items SET voorraad = voorraad + ? WHERE id = ?").bind(delta, id),
        env.DB.prepare("INSERT INTO movements (item_id, delta, reden, door) VALUES (?,?,?,?)").bind(id, delta, str(b.reden) || (delta > 0 ? "Bijgeboekt" : "Afgeboekt"), sessie.naam),
      ]);
      return json({ ok: true });
    }
    if (method === "PUT") {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const model = str(b.model), kleur = str(b.kleur), maat = str(b.maat, 20);
      if (!model || !kleur || !maat) return fail("Model, kleur en maat zijn verplicht.");
      await env.DB.prepare("UPDATE items SET model=?, kleur=?, maat=?, klant=?, inkoop=?, verkoop=?, minimum=? WHERE id=?")
        .bind(model, kleur, maat, str(b.klant) || "Algemeen", Math.max(0, num(b.inkoop)), Math.max(0, num(b.verkoop)), Math.max(0, int(b.minimum)), id)
        .run();
      return json({ ok: true });
    }
    if (method === "DELETE") {
      await env.DB.prepare("UPDATE items SET actief = 0 WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
  }

  if (path === "/api/orders" && method === "GET") return json(await listOrders(env));

  if (path === "/api/orders" && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as { klant_naam?: string; telefoon?: string; opmerking?: string; regels?: SaleInput[] };
    const klant = str(b.klant_naam, 80);
    if (!klant) return fail("Vul de naam van de klant in.");
    const regels = (b.regels ?? []).map((r) => ({ item_id: int(r.item_id), aantal: int(r.aantal), prijs: r.prijs == null ? null : Math.max(0, num(r.prijs)) }));
    if (!regels.length || regels.some((r) => r.aantal < 1 || !r.item_id)) return fail("Voeg minstens één artikel toe.");
    const ids = [...new Set(regels.map((r) => r.item_id))];
    const { results: items } = await env.DB.prepare(`SELECT id, verkoop FROM items WHERE actief = 1 AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all<{ id: number; verkoop: number }>();
    const byId = new Map(items.map((i) => [i.id, i]));
    if (regels.some((r) => !byId.has(r.item_id))) return fail("Een artikel bestaat niet meer.");
    const res = await env.DB.prepare("INSERT INTO orders (klant_naam, telefoon, opmerking, verkoper) VALUES (?,?,?,?)")
      .bind(klant, str(b.telefoon, 30) || null, str(b.opmerking, 400) || null, sessie.naam).run();
    const id = res.meta.last_row_id as number;
    await env.DB.batch(regels.map((r) => env.DB.prepare("INSERT INTO order_lines (order_id, item_id, aantal, prijs) VALUES (?,?,?,?)").bind(id, r.item_id, r.aantal, r.prijs ?? byId.get(r.item_id)!.verkoop)));
    return json({ id }, 201);
  }

  const orderMatch = path.match(/^\/api\/orders\/(\d+)\/(status|afronden|annuleer)$/);
  if (orderMatch && method === "POST") {
    const id = Number(orderMatch[1]);
    const actie = orderMatch[2];
    const o = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first<{ id: number; status: string; klant_naam: string; telefoon: string | null }>();
    if (!o) return fail("Bestelling niet gevonden.", 404);
    if (o.status === "opgehaald" || o.status === "geannuleerd") return fail("Deze bestelling is al afgerond of geannuleerd.");
    const b = (await req.json().catch(() => ({}))) as { status?: string; betaalwijze?: string };
    if (actie === "status") {
      if (b.status !== "besteld" && b.status !== "klaar") return fail("Onbekende status.");
      await env.DB.prepare("UPDATE orders SET status = ?, klaar_at = ? WHERE id = ?").bind(b.status, b.status === "klaar" ? new Date().toISOString().slice(0, 19).replace("T", " ") : null, id).run();
      return json({ ok: true });
    }
    if (actie === "annuleer") {
      await env.DB.prepare("UPDATE orders SET status = 'geannuleerd' WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
    const { results: lines } = await env.DB.prepare("SELECT item_id, aantal, prijs FROM order_lines WHERE order_id = ?").bind(id).all<SaleInput>();
    const r = await createSale(env, sessie.naam, lines, b.betaalwijze, o.klant_naam, o.telefoon);
    if (!r.ok) return fail(r.fout);
    await env.DB.prepare("UPDATE orders SET status = 'opgehaald', sale_id = ?, afgerond_at = datetime('now') WHERE id = ?").bind(r.id, id).run();
    return json({ ok: true, sale_id: r.id, totaal: r.totaal });
  }

  if (path === "/api/invoices" && method === "GET") return json(await listInvoices(env));

  if (path === "/api/invoices" && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown> & { regels?: { omschrijving?: string; aantal?: number; prijs?: number }[] };
    const klant = str(b.klant_naam, 80);
    if (!klant) return fail("Vul de naam van de klant in.");
    const datum = str(b.datum, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || Number.isNaN(Date.parse(datum))) return fail("Kies een geldige factuurdatum.");
    const regels = (b.regels ?? []).map((r) => ({ omschrijving: str(r.omschrijving, 200), aantal: int(r.aantal), prijs: Math.max(0, num(r.prijs)) }));
    if (!regels.length || regels.some((r) => !r.omschrijving || r.aantal < 1)) return fail("Elke regel heeft een omschrijving en een aantal van minstens 1 nodig.");
    const btw = Math.min(100, Math.max(0, num(b.btw_pct)));
    // De teller loopt door over de jaren heen; de INSERT..SELECT is één statement, dus twee gelijktijdige facturen krijgen nooit hetzelfde nummer.
    const res = await env.DB.prepare(
      `INSERT INTO invoices (nummer, datum, klant_naam, tav, adres, telefoon, betaalwijze, btw_pct, opmerking, gemaakt_door)
       SELECT COALESCE(MAX(nummer), ?) + 1, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM invoices`,
    ).bind(FIRST_INVOICE - 1, datum, klant, str(b.tav, 80) || null, str(b.adres, 160) || null, str(b.telefoon, 30) || null,
      str(b.betaalwijze, 30) || "Overmaking", btw, str(b.opmerking, 600) || null, sessie.naam).run();
    const id = res.meta.last_row_id as number;
    await env.DB.batch(regels.map((r) => env.DB.prepare("INSERT INTO invoice_lines (invoice_id, omschrijving, aantal, prijs) VALUES (?,?,?,?)").bind(id, r.omschrijving, r.aantal, r.prijs)));
    return json({ id }, 201);
  }

  const invMatch = path.match(/^\/api\/invoices\/(\d+)\/status$/);
  if (invMatch && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as { status?: string };
    if (b.status !== "open" && b.status !== "betaald" && b.status !== "geannuleerd") return fail("Onbekende status.");
    const res = await env.DB.prepare("UPDATE invoices SET status = ?, betaald_at = ? WHERE id = ?")
      .bind(b.status, b.status === "betaald" ? new Date().toISOString().slice(0, 19).replace("T", " ") : null, Number(invMatch[1])).run();
    if (!res.meta.changes) return fail("Factuur niet gevonden.", 404);
    return json({ ok: true });
  }

  if (path === "/api/stats/maanden" && method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT strftime('%Y-%m', created_at) AS ym, SUM(totaal) AS omzet, COUNT(*) AS aantal FROM sales WHERE geannuleerd = 0 AND created_at >= date('now','start of month','-24 months') GROUP BY ym",
    ).all();
    return json(results);
  }

  if (path === "/api/sales" && method === "GET") {
    const limit = Math.min(1000, Math.max(1, int(url.searchParams.get("limit")) || 500));
    return json(await listSales(env, limit));
  }

  if (path === "/api/sales" && method === "POST") {
    const b = (await req.json().catch(() => ({}))) as { regels?: SaleInput[]; betaalwijze?: string; klant_naam?: string; telefoon?: string };
    const r = await createSale(env, sessie.naam, b.regels ?? [], b.betaalwijze, b.klant_naam, b.telefoon);
    return r.ok ? json({ id: r.id, totaal: r.totaal, winst: r.winst }, 201) : fail(r.fout);
  }

  const cancelMatch = path.match(/^\/api\/sales\/(\d+)\/annuleer$/);
  if (cancelMatch && method === "POST") {
    const id = Number(cancelMatch[1]);
    const sale = await env.DB.prepare("SELECT geannuleerd FROM sales WHERE id = ?").bind(id).first<{ geannuleerd: number }>();
    if (!sale) return fail("Verkoop niet gevonden.", 404);
    if (sale.geannuleerd) return fail("Deze verkoop is al geannuleerd.");
    const { results: lines } = await env.DB.prepare("SELECT item_id, aantal FROM sale_lines WHERE sale_id = ?").bind(id).all<{ item_id: number; aantal: number }>();
    await env.DB.batch([
      env.DB.prepare("UPDATE sales SET geannuleerd = 1 WHERE id = ?").bind(id),
      ...lines.flatMap((l) => [
        env.DB.prepare("UPDATE items SET voorraad = voorraad + ? WHERE id = ?").bind(l.aantal, l.item_id),
        env.DB.prepare("INSERT INTO movements (item_id, delta, reden, door) VALUES (?,?,?,?)").bind(l.item_id, l.aantal, `Verkoop #${id} geannuleerd`, sessie.naam),
      ]),
    ]);
    return json({ ok: true });
  }

  return fail("Niet gevonden.", 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (url.pathname === "/api/aanvraag") {
      const origin = req.headers.get("origin") ?? "";
      const cors: Record<string, string> = SITE_ORIGINS.includes(origin)
        ? { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", vary: "origin" }
        : {};
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (!SITE_ORIGINS.includes(origin)) return fail("Verboden.", 403);
      try {
        const res = await handle(req, env, url);
        const h = new Headers(res.headers);
        for (const [k, v] of Object.entries(cors)) h.set(k, v);
        return new Response(res.body, { status: res.status, headers: h });
      } catch (e) {
        console.error(e);
        return new Response(JSON.stringify({ fout: "Er ging iets mis op de server." }), { status: 500, headers: { "content-type": "application/json", ...cors } });
      }
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      const origin = req.headers.get("origin");
      if (origin && new URL(origin).host !== url.host) return fail("Verboden.", 403);
    }
    try {
      return await handle(req, env, url);
    } catch (e) {
      console.error(e);
      return fail("Er ging iets mis op de server.", 500);
    }
  },
} satisfies ExportedHandler<Env>;
