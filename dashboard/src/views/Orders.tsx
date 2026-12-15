import { useMemo, useState } from "react";
import { RiAddLine, RiArrowGoBackLine, RiCheckLine, RiDeleteBinLine, RiPhoneLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { PAYMENTS, api, dayLabel, itemName, num, parseDate, srd, timeLabel, type Item, type Order } from "@/lib";
import type { Data } from "@/App";
import { Swatch } from "@/views/shared";

type Tab = "besteld" | "klaar" | "opgehaald";
const totaalVan = (o: Order) => o.regels.reduce((t, l) => t + l.aantal * l.prijs, 0);

export function Orders({ data }: { data: Data }) {
  const { orders, items, reload } = data;
  const [tab, setTab] = useState<Tab>("besteld");
  const [q, setQ] = useState("");
  const [nieuw, setNieuw] = useState(false);
  const [afronden, setAfronden] = useState<Order | null>(null);
  const [annuleer, setAnnuleer] = useState<Order | null>(null);

  const teller = useMemo(() => ({
    besteld: orders.filter((o) => o.status === "besteld").length,
    klaar: orders.filter((o) => o.status === "klaar").length,
    opgehaald: orders.filter((o) => o.status === "opgehaald").length,
  }), [orders]);

  const lijst = useMemo(() => {
    const t = q.trim().toLowerCase();
    const rows = orders.filter((o) => o.status === tab && (!t || `${o.klant_naam} ${o.telefoon ?? ""} ${o.regels.map((l) => `${l.model} ${l.kleur} ${l.maat}`).join(" ")}`.toLowerCase().includes(t)));
    // Oudste eerst bij openstaande bestellingen, nieuwste eerst bij afgeronde
    return tab === "opgehaald" ? rows : [...rows].reverse();
  }, [orders, tab, q]);

  // Wat moet er nog gemaakt of ingekocht worden: gevraagd aantal minus voorraad
  const tekorten = useMemo(() => {
    const per = new Map<number, { l: Order["regels"][number]; nodig: number }>();
    for (const o of orders) if (o.status === "besteld") for (const l of o.regels) {
      const e = per.get(l.item_id) ?? { l, nodig: 0 };
      e.nodig += l.aantal; per.set(l.item_id, e);
    }
    const byItem = new Map(items.map((i) => [i.id, i]));
    return [...per.values()].map((e) => ({ ...e, voorraad: byItem.get(e.l.item_id)?.voorraad ?? e.l.voorraad })).map((e) => ({ ...e, tekort: Math.max(0, e.nodig - e.voorraad) }))
      .filter((e) => e.tekort > 0).sort((a, b) => b.tekort - a.tekort);
  }, [orders, items]);

  async function zetStatus(o: Order, status: "besteld" | "klaar") {
    try { await api(`/orders/${o.id}/status`, { body: { status } }); await reload(); toast.success(status === "klaar" ? `Bestelling van ${o.klant_naam} staat klaar` : "Terug naar Te maken"); if (status === "klaar") setTab("klaar"); }
    catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-2-semibold text-text-primary">Bestellingen</h1>
          <p className="text-body-regular text-text-tertiary">Wat klanten hebben besteld omdat het niet op voorraad was.</p>
        </div>
        <Button leadingIcon={RiAddLine} onClick={() => setNieuw(true)}>Nieuwe bestelling</Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 overflow-x-auto px-1">
          <SegmentedControl aria-label="Status" selectedKeys={[tab]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setTab(String(v) as Tab); }}>
            <SegmentedControlItem id="besteld">Te maken ({teller.besteld})</SegmentedControlItem>
            <SegmentedControlItem id="klaar">Klaar om op te halen ({teller.klaar})</SegmentedControlItem>
            <SegmentedControlItem id="opgehaald">Afgerond ({teller.opgehaald})</SegmentedControlItem>
          </SegmentedControl>
        </div>
        <SearchField aria-label="Zoek een bestelling" placeholder="Zoek op klant, nummer of artikel…" value={q} onChange={setQ} className="w-full sm:w-80" />
      </div>

      {tab === "besteld" && tekorten.length > 0 && (
        <section className="tile p-4">
          <h2 className="mb-1 text-headline-semibold text-text-primary">Nog bij te maken of in te kopen</h2>
          <p className="mb-2 text-body-regular text-text-tertiary">Besteld, minus wat er nu op voorraad is.</p>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {tekorten.map((e) => (
              <li key={e.l.item_id} className="flex items-center gap-3 border-b border-border-table py-2.5">
                <Swatch kleur={e.l.kleur} />
                <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{itemName(e.l)}</span>
                <span className="tabular text-caption-1-regular text-text-tertiary">besteld {e.nodig} · voorraad {e.voorraad}</span>
                <Chip color="rose" variant="caption">{e.tekort} tekort</Chip>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lijst.length === 0 ? (
        <p className="sheet p-10 text-center text-body-regular text-text-tertiary">
          {tab === "besteld" ? "Geen openstaande bestellingen." : tab === "klaar" ? "Er ligt niets klaar om op te halen." : "Nog geen afgeronde bestellingen."}
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {lijst.map((o) => (
            <article key={o.id} className="sheet flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-headline-semibold text-text-primary">{o.klant_naam}</h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-caption-1-regular text-text-tertiary">
                    <span className="tabular">#{o.id} · {dayLabel(parseDate(o.created_at))} {timeLabel(parseDate(o.created_at))}</span>
                    {o.telefoon && <a href={`tel:${o.telefoon}`} className="inline-flex items-center gap-1 text-text-secondary underline-offset-2 hover:underline"><RiPhoneLine className="size-3.5" aria-hidden />{o.telefoon}</a>}
                  </div>
                </div>
                <span className="tabular text-headline-semibold text-text-primary">{srd(totaalVan(o))}</span>
              </div>

              <ul>
                {o.regels.map((l) => {
                  const nu = items.find((i) => i.id === l.item_id)?.voorraad ?? l.voorraad;
                  return (
                    <li key={l.id} className="flex items-center gap-2.5 border-t border-border-table py-2 first:border-0">
                      <Swatch kleur={l.kleur} />
                      <span className="min-w-0 flex-1 truncate text-body-regular text-text-primary">{l.aantal}× {itemName(l)}</span>
                      {o.status === "besteld" && (nu >= l.aantal ? <Chip color="lime" variant="caption">op voorraad</Chip> : <Chip color="rose" variant="caption">{nu === 0 ? "niet op voorraad" : `nog ${nu}`}</Chip>)}
                    </li>
                  );
                })}
              </ul>
              {o.opmerking && <p className="rounded-lg bg-background-secondary-default px-3 py-2 text-body-regular text-text-secondary">{o.opmerking}</p>}

              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                {o.status === "besteld" && <>
                  <Button leadingIcon={RiCheckLine} onClick={() => zetStatus(o, "klaar")}>Markeer als klaar</Button>
                  <Button variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Bestelling ${o.id} annuleren`} className="ms-auto" onClick={() => setAnnuleer(o)} />
                </>}
                {o.status === "klaar" && <>
                  <Button leadingIcon={RiCheckLine} onClick={() => setAfronden(o)}>Opgehaald · afrekenen</Button>
                  <Button variant="secondary" leadingIcon={RiArrowGoBackLine} onClick={() => zetStatus(o, "besteld")}>Terug</Button>
                  <Button variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Bestelling ${o.id} annuleren`} className="ms-auto" onClick={() => setAnnuleer(o)} />
                </>}
                {o.status === "opgehaald" && <span className="text-caption-1-regular text-text-tertiary">Opgehaald {o.afgerond_at ? `op ${dayLabel(parseDate(o.afgerond_at))}` : ""} · verkoop #{o.sale_id}</span>}
              </div>
            </article>
          ))}
        </div>
      )}

      {nieuw && <NewOrderModal items={items} onClose={() => setNieuw(false)} onDone={async () => { await reload(); setTab("besteld"); }} />}
      {afronden && <FinishModal order={afronden} onClose={() => setAfronden(null)} onDone={reload} />}
      {annuleer && (
        <Modal isOpen onOpenChange={(o) => !o && setAnnuleer(null)} size="sm">
          <ModalHeader title={`Bestelling van ${annuleer.klant_naam} annuleren?`} description="De bestelling verdwijnt uit de lijst. Er verandert niets aan de voorraad." tone="danger" />
          <ModalFooter>
            <Button variant="secondary" onClick={() => setAnnuleer(null)}>Nee, laten staan</Button>
            <Button variant="danger" onClick={async () => { try { await api(`/orders/${annuleer.id}/annuleer`, { body: {} }); await reload(); toast.success("Bestelling geannuleerd"); } catch (e) { toast.error((e as Error).message); } setAnnuleer(null); }}>Ja, annuleren</Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
}

function FinishModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => Promise<void> }) {
  const [pay, setPay] = useState<string>("Contant");
  const [bezig, setBezig] = useState(false);
  async function go() {
    setBezig(true);
    try {
      const r = await api<{ sale_id: number; totaal: number }>(`/orders/${order.id}/afronden`, { body: { betaalwijze: pay } });
      await onDone();
      toast.success(`Opgehaald · verkoop #${r.sale_id} vastgelegd (${srd(r.totaal)})`);
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBezig(false); }
  }
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()} size="sm">
      <ModalHeader title="Bestelling afgeven" description={`${order.klant_naam} · ${num(order.regels.reduce((t, l) => t + l.aantal, 0))} stuks · ${srd(totaalVan(order))}. Dit wordt een verkoop en de voorraad gaat omlaag.`} />
      <ModalBody>
        <div className="py-2">
          <p className="mb-2 text-body-medium text-text-primary">Hoe is er betaald?</p>
          <SegmentedControl aria-label="Betaalwijze" selectedKeys={[pay]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setPay(String(v)); }}>
            {PAYMENTS.map((p) => <SegmentedControlItem key={p} id={p}>{p}</SegmentedControlItem>)}
          </SegmentedControl>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={bezig} onClick={go}>{bezig ? "Bezig…" : "Vastleggen als verkoop"}</Button>
      </ModalFooter>
    </Modal>
  );
}

type Regel = { item_id: number; aantal: number; prijs: number };

function NewOrderModal({ items, onClose, onDone }: { items: Item[]; onClose: () => void; onDone: () => Promise<void> }) {
  const [klant, setKlant] = useState("");
  const [tel, setTel] = useState("");
  const [opm, setOpm] = useState("");
  const [zoek, setZoek] = useState("");
  const [regels, setRegels] = useState<Regel[]>([]);
  const [bezig, setBezig] = useState(false);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const gevonden = useMemo(() => {
    // "zwart maat S", "polo blauw kind 12", "kangoeroe high": losse woorden, "maat/kleur/model" tellen niet mee.
    const woorden = zoek.trim().toLowerCase().replace(/-/g, "").split(/\s+/).filter((w) => w && !["maat", "kleur", "model", "voor", "van"].includes(w));
    if (!woorden.length) return [];
    return items.filter((i) => {
      const tokens = `${i.model} ${i.kleur} ${i.maat} ${i.klant}`.toLowerCase().replace(/-/g, "").split(/[\s·]+/).filter(Boolean);
      // Korte woorden (s, m, xl, 12) moeten een heel woord zijn, langere mogen het begin van een woord zijn.
      return woorden.every((w) => tokens.some((t) => (w.length <= 2 ? t === w : t.startsWith(w)))) && !regels.some((r) => r.item_id === i.id);
    });
  }, [items, zoek, regels]);

  const totaal = regels.reduce((t, r) => t + r.aantal * r.prijs, 0);
  const geldig = klant.trim() && regels.length > 0;
  const upd = (id: number, patch: Partial<Regel>) => setRegels((c) => c.map((r) => (r.item_id === id ? { ...r, ...patch } : r)));

  async function save() {
    setBezig(true);
    try {
      await api("/orders", { body: { klant_naam: klant, telefoon: tel, opmerking: opm, regels } });
      await onDone();
      toast.success(`Bestelling van ${klant} opgeslagen`);
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBezig(false); }
  }

  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()} size="lg">
      <ModalHeader title="Nieuwe bestelling" description="Kies de artikelen die de klant wil, ook als ze nu niet op voorraad zijn." />
      <ModalBody>
        <div className="flex flex-col gap-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Naam klant" value={klant} onChange={setKlant} isRequired autoComplete="off" />
            <Input label="Telefoonnummer" type="tel" inputMode="tel" value={tel} onChange={setTel} autoComplete="off" />
          </div>

          <div>
            <SearchField label="Artikel toevoegen" placeholder="Zoek op model, kleur, maat of klant…" value={zoek} onChange={setZoek} />
            {gevonden.length > 0 && (<>
              <p className="mt-2 text-caption-1-regular text-text-tertiary">{gevonden.length} {gevonden.length === 1 ? "artikel" : "artikelen"} gevonden</p>
              <ul className="mt-1 max-h-72 overflow-y-auto rounded-xl border border-border-table">
                {gevonden.map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => { setRegels((c) => [...c, { item_id: i.id, aantal: 1, prijs: i.verkoop }]); setZoek(""); }}
                      className="flex w-full cursor-pointer items-center gap-2.5 border-b border-border-table px-3 py-2 text-start outline-none last:border-0 hover:bg-background-secondary-default focus-visible:bg-background-secondary-default">
                      <Swatch kleur={i.kleur} />
                      <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{itemName(i)} <span className="text-text-tertiary">· {i.klant}</span></span>
                      {i.voorraad === 0 ? <Chip color="rose" variant="caption">niet op voorraad</Chip> : <span className="tabular text-caption-1-regular text-text-tertiary">{i.voorraad} op voorraad</span>}
                    </button>
                  </li>
                ))}
              </ul></>
            )}
            {zoek.trim() && gevonden.length === 0 && <p className="mt-2 text-caption-1-regular text-text-tertiary">Niets gevonden. Staat het artikel er nog niet in, voeg het dan eerst toe bij Voorraad (met 0 stuks).</p>}
          </div>

          {regels.length > 0 && (
            <ul className="flex flex-col">
              {regels.map((r) => {
                const it = byId.get(r.item_id)!;
                return (
                  <li key={r.item_id} className="flex flex-wrap items-center gap-3 border-b border-border-table py-2.5">
                    <Swatch kleur={it.kleur} />
                    <span className="min-w-0 flex-1 basis-40 truncate text-body-medium text-text-primary">{itemName(it)}</span>
                    <NumberField aria-label="Aantal" size="small" minValue={1} value={r.aantal} onChange={(v) => upd(r.item_id, { aantal: Number.isNaN(v) ? 1 : v })} className="w-28" />
                    <NumberField aria-label="Prijs per stuk" size="small" hideSteppers minValue={0} value={r.prijs} onChange={(v) => upd(r.item_id, { prijs: Number.isNaN(v) ? 0 : v })} className="w-24" />
                    <span className="tabular w-20 text-end text-body-medium text-text-primary">{srd(r.aantal * r.prijs)}</span>
                    <Button variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={() => setRegels((c) => c.filter((x) => x.item_id !== r.item_id))} />
                  </li>
                );
              })}
              <li className="flex justify-end pt-3"><span className="tabular text-headline-semibold text-text-primary">Totaal {srd(totaal)}</span></li>
            </ul>
          )}

          <Input label="Opmerking" value={opm} onChange={setOpm} placeholder="Bijv. logo op de borst, voor 20 december nodig" autoComplete="off" />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!geldig || bezig} onClick={save}>{bezig ? "Bezig…" : "Bestelling opslaan"}</Button>
      </ModalFooter>
    </Modal>
  );
}
