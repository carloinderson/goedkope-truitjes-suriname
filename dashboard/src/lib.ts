export type Item = {
  id: number; model: string; kleur: string; maat: string; klant: string;
  inkoop: number; verkoop: number; voorraad: number; minimum: number;
};
export type SaleLine = {
  id: number; sale_id: number; item_id: number; aantal: number; prijs: number; inkoop: number;
  model: string; kleur: string; maat: string; klant: string;
};
export type Sale = {
  id: number; created_at: string; betaalwijze: string; totaal: number; winst: number;
  klant_naam: string | null; telefoon: string | null; verkoper: string | null; geannuleerd: number; regels: SaleLine[];
};

export type OrderLine = { id: number; order_id: number; item_id: number; aantal: number; prijs: number; model: string; kleur: string; maat: string; klant: string; voorraad: number };
export type OrderStatus = "besteld" | "klaar" | "opgehaald" | "geannuleerd";
export type Order = {
  id: number; created_at: string; klant_naam: string; telefoon: string | null; opmerking: string | null;
  status: OrderStatus; verkoper: string | null; klaar_at: string | null; afgerond_at: string | null; sale_id: number | null; regels: OrderLine[];
};

export const PAYMENTS = ["Contant", "Pin", "Mope", "Overschrijving"] as const;
export const MODELS = ["T-shirt", "Polo", "Gymshirt", "Gymbroek"];
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Kind 2", "Kind 4", "Kind 6", "Kind 8", "Kind 10", "Kind 12", "Kind 14"];

/** Kleurnamen die in de winkel voorkomen (Nederlands en Engels), naar een echte kleur. */
const HEX: Record<string, string> = {
  groen: "#1faa4b", lichtgroen: "#6fcf3c", donkergroen: "#0f5b33", rood: "#d3202f", geel: "#f7c600", oranje: "#f58220",
  blauw: "#1f63c9", lichtblauw: "#4fb3e8", donkerblauw: "#142a63", marine: "#142a63", navy: "#142a63", zwart: "#17181b", wit: "#f4f4f1",
  roze: "#ee5fa7", paars: "#6b3fa0", turquoise: "#14a3a3", grijs: "#8d9197", bruin: "#7a4a2b", bordeaux: "#7a1230",
  beige: "#d9c7a3", creme: "#efe6cf", goud: "#d4a017", zilver: "#bfc3c8",
  "royal blue": "#1d4ed8", "turquoise blue": "#1fb8c9", "aqua blue": "#3fc6d8", "baby blue": "#9cc9f0", "deep blue": "#12307a",
  "heather blue": "#6f8fc0", teal: "#0f8b8d", "emerald green": "#0b8f5a", "heather emerald green": "#4aa583", "heather green": "#6aa56f",
  "kelly green": "#2faa3f", "lime green": "#8fd13a", brown: "#7a4a2b", "dark grey": "#4b4f55", "light grey": "#c3c6cb",
  "heather grey": "#a5a9ae", "dark heather grey": "#6a6e74", "heather red": "#b8444d", "light pink": "#f6c1d9", "light rose": "#f2a9c4", rose: "#e0457f",
};
const BASIS: [string, string][] = [
  ["blue", "#1f63c9"], ["blauw", "#1f63c9"], ["green", "#1faa4b"], ["groen", "#1faa4b"], ["grey", "#8d9197"], ["gray", "#8d9197"], ["grijs", "#8d9197"],
  ["red", "#d3202f"], ["rood", "#d3202f"], ["pink", "#ee5fa7"], ["roze", "#ee5fa7"], ["yellow", "#f7c600"], ["geel", "#f7c600"],
  ["orange", "#f58220"], ["oranje", "#f58220"], ["purple", "#6b3fa0"], ["paars", "#6b3fa0"], ["black", "#17181b"], ["white", "#f4f4f1"],
];
/** Eerst de volledige naam, anders het kleurwoord erin ("Ocean blue" wordt blauw). Alleen onbekende namen worden warm grijs. */
export const kleurHex = (naam: string) => {
  const n = naam.trim().toLowerCase();
  return HEX[n] ?? BASIS.find(([w]) => n.includes(w))?.[1] ?? "#b9b4a8";
};

const nf = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 });
export const num = (n: number) => nf.format(Math.round(n));
export const srd = (n: number) => `SRD ${nf.format(Math.round(n))}`;

/** D1 bewaart UTC als "YYYY-MM-DD HH:MM:SS". */
export const parseDate = (s: string) => new Date(s.replace(" ", "T") + "Z");
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const dayLabel = (d: Date) => new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short" }).format(d);
export const timeLabel = (d: Date) => new Intl.DateTimeFormat("nl-NL", { hour: "2-digit", minute: "2-digit" }).format(d);

export const itemName = (i: { model: string; kleur: string; maat: string }) => `${i.model} · ${i.kleur} · ${i.maat}`;

/* ------------------------------------------------------------------ API */

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "/login") onUnauthorized();
    throw new Error((data as { fout?: string }).fout ?? "Er ging iets mis.");
  }
  return data as T;
}

/* ------------------------------------------------------------------ facturen */

export type InvoiceLine = { id: number; invoice_id: number; omschrijving: string; aantal: number; prijs: number };
export type InvoiceStatus = "open" | "betaald" | "geannuleerd";
export type Invoice = {
  id: number; nummer: number; created_at: string; datum: string; klant_naam: string; tav: string | null; adres: string | null;
  telefoon: string | null; betaalwijze: string; btw_pct: number; opmerking: string | null; status: InvoiceStatus;
  betaald_at: string | null; gemaakt_door: string | null; regels: InvoiceLine[];
};

const nf2 = new Intl.NumberFormat("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Bedrag zoals op de factuur: SRD 5.250,00 */
export const srd2 = (n: number) => `SRD ${nf2.format(n)}`;
/** 2026-09-22 wordt 22.09.2026 */
export const factuurDatum = (ymd: string) => ymd.split("-").reverse().join(".");
/** Doorlopende teller, het jaar komt uit de factuurdatum: GTSNV2026-0938 */
export const factuurNummer = (i: { nummer: number; datum: string }) => `GTSNV${i.datum.slice(0, 4)}-${String(i.nummer).padStart(4, "0")}`;
export const factuurTotalen = (i: { regels: { aantal: number; prijs: number }[]; btw_pct: number }) => {
  const excl = Math.round(i.regels.reduce((t, r) => t + r.aantal * r.prijs, 0) * 100) / 100;
  const btw = Math.round(excl * i.btw_pct) / 100;
  return { excl, btw, totaal: Math.round((excl + btw) * 100) / 100 };
};
export const todayYmd = () => dayKey(new Date());
