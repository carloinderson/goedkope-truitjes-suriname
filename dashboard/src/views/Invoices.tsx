import { useCallback, useEffect, useMemo, useState } from "react";
import { RiAddLine, RiCheckLine, RiDeleteBinLine, RiEyeLine, RiArrowGoBackLine, RiProhibitedLine, RiCloseLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Switch } from "@/components/base/switch/switch";
import { Textarea } from "@/components/base/textarea/textarea";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { InvoicePreview } from "@/components/application/InvoiceSheet";
import { api, factuurDatum, factuurNummer, factuurTotalen, itemName, srd2, todayYmd, type Invoice, type InvoiceStatus } from "@/lib";
import type { Data } from "@/App";
import { Swatch } from "@/views/shared";

type Filter = "open" | "betaald" | "geannuleerd";
type List = { facturen: Invoice[]; volgend: number };
const BETAAL = ["Overmaking", "Contant", "Pin", "Mope"];

export function Invoices({ data }: { data: Data }) {
  const [lijst, setLijst] = useState<List | null>(null);
  const [filter, setFilter] = useState<Filter>("open");
  const [q, setQ] = useState("");
  const [nieuw, setNieuw] = useState(false);
  const [toon, setToon] = useState<Invoice | null>(null);

  const load = useCallback(() => api<List>("/invoices").then((l) => { setLijst(l); return l; }).catch((e) => { toast.error((e as Error).message); return null; }), []);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (lijst?.facturen ?? []).filter((f) => f.status === filter && (!t || `${factuurNummer(f)} ${f.klant_naam}`.toLowerCase().includes(t)));
  }, [lijst, filter, q]);
  const teller = (s: InvoiceStatus) => (lijst?.facturen ?? []).filter((f) => f.status === s).length;
  const openstaand = (lijst?.facturen ?? []).filter((f) => f.status === "open").reduce((t, f) => t + factuurTotalen(f).totaal, 0);

  async function zet(f: Invoice, status: InvoiceStatus) {
    try {
      await api(`/invoices/${f.id}/status`, { body: { status } });
      await load();
      toast.success(status === "betaald" ? `${factuurNummer(f)} is betaald` : status === "geannuleerd" ? `${factuurNummer(f)} is vervallen verklaard` : `${factuurNummer(f)} staat weer open`);
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-2-semibold text-text-primary">Facturen</h1>
          <p className="text-body-regular text-text-tertiary">
            {lijst ? <>Volgend factuurnummer: <span className="tabular text-text-secondary">GTSNV{todayYmd().slice(0, 4)}-{String(lijst.volgend).padStart(4, "0")}</span> · nog te ontvangen <span className="tabular text-text-secondary">{srd2(openstaand)}</span></> : "\u00a0"}
          </p>
        </div>
        <Button leadingIcon={RiAddLine} onClick={() => setNieuw(true)} isDisabled={!lijst}>Nieuwe factuur</Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 overflow-x-auto px-1">
          <SegmentedControl aria-label="Status" selectedKeys={[filter]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setFilter(String(v) as Filter); }}>
            <SegmentedControlItem id="open">Openstaand ({teller("open")})</SegmentedControlItem>
            <SegmentedControlItem id="betaald">Betaald ({teller("betaald")})</SegmentedControlItem>
            <SegmentedControlItem id="geannuleerd">Vervallen ({teller("geannuleerd")})</SegmentedControlItem>
          </SegmentedControl>
        </div>
        <SearchField aria-label="Zoek een factuur" placeholder="Zoek op klant of nummer…" value={q} onChange={setQ} className="w-full sm:w-80" />
      </div>

      {lijst && rows.length === 0 ? (
        <p className="sheet p-10 text-center text-body-regular text-text-tertiary">
          {filter === "open" ? "Geen openstaande facturen." : filter === "betaald" ? "Nog geen betaalde facturen." : "Geen vervallen facturen."}
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((f) => {
            const t = factuurTotalen(f);
            return (
              <article key={f.id} className="sheet flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-headline-semibold text-text-primary">{f.klant_naam}</h3>
                    <span className="tabular text-caption-1-regular text-text-tertiary">{factuurNummer(f)} · {factuurDatum(f.datum)}</span>
                  </div>
                  <span className="tabular text-headline-semibold text-text-primary">{srd2(t.totaal)}</span>
                </div>
                <p className="truncate text-body-regular text-text-secondary">
                  {f.regels.map((r) => `${r.aantal}× ${r.omschrijving}`).join(" · ")}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  <Button variant="secondary" leadingIcon={RiEyeLine} onClick={() => setToon(f)}>Bekijken / PDF</Button>
                  {f.status === "open" && <Button leadingIcon={RiCheckLine} onClick={() => zet(f, "betaald")}>Markeer als betaald</Button>}
                  {f.status !== "open" && <Button variant="ghost" leadingIcon={RiArrowGoBackLine} onClick={() => zet(f, "open")}>Weer openzetten</Button>}
                  {f.status === "open" && <Button variant="ghost" iconOnly leadingIcon={RiProhibitedLine} aria-label={`${factuurNummer(f)} laten vervallen`} className="ms-auto" onClick={() => zet(f, "geannuleerd")} />}
                  {f.status === "betaald" && <Chip color="lime" variant="caption">betaald</Chip>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {nieuw && lijst && (
        <NewInvoiceModal data={data} volgend={lijst.volgend} onClose={() => setNieuw(false)}
          onDone={async (id) => { setFilter("open"); const l = await load(); setToon(l?.facturen.find((x) => x.id === id) ?? null); }} />
      )}
      {toon && <InvoicePreview f={toon} onClose={() => setToon(null)} />}
    </div>
  );
}

type Regel = { key: number; itemId?: number; omschrijving: string; aantal: number; prijs: number };
let sleutel = 1;

function NewInvoiceModal({ data, volgend, onClose, onDone }: { data: Data; volgend: number; onClose: () => void; onDone: (id: number) => Promise<void> }) {
  const { items, orders } = data;
  const [klant, setKlant] = useState("");
  const [tav, setTav] = useState("");
  const [adres, setAdres] = useState("");
  const [tel, setTel] = useState("");
  const [datum, setDatum] = useState(todayYmd());
  const [betaal, setBetaal] = useState("Overmaking");
  const [onderwijs, setOnderwijs] = useState(false);
  const [btw, setBtw] = useState(10);
  const [opmEdit, setOpmEdit] = useState<string | null>(null);
  const [regels, setRegels] = useState<Regel[]>([]);
  const [zoek, setZoek] = useState("");
  const [kies, setKies] = useState(false);
  const [bezig, setBezig] = useState(false);

  const standaardOpm = [
    `Op deze levering is ${String(btw).replace(".", ",")}% BTW van toepassing.`,
    ...(onderwijs ? ["Onderwijsinstellingen in Suriname zijn vrijgesteld van BTW."] : []),
    "Prijzen p/st. zijn exclusief BTW.",
  ].join("\n");
  const opmerking = opmEdit ?? standaardOpm;

  const gevonden = useMemo(() => {
    const woorden = zoek.trim().toLowerCase().replace(/-/g, "").split(/\s+/).filter((w) => w && !["maat", "kleur", "model", "voor", "van"].includes(w));
    if (!woorden.length) return items;
    return items.filter((i) => {
      const tokens = `${i.model} ${i.kleur} ${i.maat} ${i.klant}`.toLowerCase().replace(/-/g, "").split(/[\s·]+/).filter(Boolean);
      return woorden.every((w) => tokens.some((t) => (w.length <= 2 ? t === w : t.startsWith(w))));
    });
  }, [items, zoek]);
  const aantalInFactuur = (i: (typeof items)[number]) => regels.filter((r) => r.itemId === i.id).reduce((t, r) => t + r.aantal, 0);

  const upd = (key: number, patch: Partial<Regel>) => setRegels((c) => c.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const regelVanItem = (i: (typeof items)[number]): Regel => ({ key: sleutel++, itemId: i.id, omschrijving: `${i.model} ${i.kleur}, maat ${i.maat}`, aantal: 1, prijs: i.verkoop });

  function uitBestelling(id: string) {
    const o = orders.find((x) => String(x.id) === id);
    if (!o) return;
    setKlant(o.klant_naam);
    if (o.telefoon) setTel(o.telefoon);
    setRegels(o.regels.map((l) => ({ key: sleutel++, itemId: l.item_id, omschrijving: `${l.model} ${l.kleur}, maat ${l.maat}`, aantal: l.aantal, prijs: l.prijs })));
  }

  const t = factuurTotalen({ regels, btw_pct: btw });
  const geldig = klant.trim() && /^\d{4}-\d{2}-\d{2}$/.test(datum) && regels.length > 0 && regels.every((r) => r.omschrijving.trim() && r.aantal >= 1);

  async function save() {
    setBezig(true);
    try {
      const r = await api<{ id: number }>("/invoices", { body: { klant_naam: klant, tav, adres, telefoon: tel, datum, betaalwijze: betaal, btw_pct: btw, opmerking, regels } });
      toast.success(`Factuur voor ${klant} gemaakt`);
      onClose();
      await onDone(r.id);
    } catch (e) { toast.error((e as Error).message); } finally { setBezig(false); }
  }

  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()} size="lg">
      <ModalHeader title="Nieuwe factuur" description={`Wordt factuurnummer ${String(volgend).padStart(4, "0")} (de teller loopt door).`} />
      <ModalBody>
        <div className="flex flex-col gap-5 py-2">
          {orders.length > 0 && (
            <label className="flex flex-col gap-1.5">
              <span className="text-body-medium text-text-primary">Overnemen uit een bestelling (niet verplicht)</span>
              <select defaultValue="" onChange={(e) => uitBestelling(e.target.value)}
                className="h-11 rounded-xl border border-border-button-default bg-background-primary-default px-3 text-body-regular text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <option value="">Kies een bestelling…</option>
                {orders.filter((o) => o.status !== "geannuleerd").map((o) => (
                  <option key={o.id} value={o.id}>#{o.id} · {o.klant_naam} · {o.regels.reduce((s, l) => s + l.aantal, 0)} stuks</option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Naam klant" value={klant} onChange={setKlant} isRequired autoComplete="off" />
            <Input label="T.a.v. (contactpersoon)" value={tav} onChange={setTav} autoComplete="off" placeholder="Bijv. Mevr. Melody" />
            <Input label="Adres" value={adres} onChange={setAdres} autoComplete="off" placeholder="Straat en nummer, plaats" />
            <Input label="Telefoonnummer" type="tel" inputMode="tel" value={tel} onChange={setTel} autoComplete="off" />
            <Input label="Factuurdatum" type="date" value={datum} onChange={setDatum} isRequired />
            <div>
              <p className="mb-1.5 text-body-medium text-text-primary">Betaalwijze</p>
              <SegmentedControl aria-label="Betaalwijze" selectedKeys={[betaal]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setBetaal(String(v)); }}>
                {BETAAL.map((p) => <SegmentedControlItem key={p} id={p}>{p}</SegmentedControlItem>)}
              </SegmentedControl>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant={kies ? "secondary" : "primary"} size="small" leadingIcon={kies ? RiCloseLine : RiAddLine} onClick={() => { setKies((v) => !v); setZoek(""); }}>
                {kies ? "Klaar met kiezen" : "Artikel kiezen uit voorraad"}
              </Button>
              <Button variant="ghost" size="small" leadingIcon={RiAddLine} onClick={() => setRegels((c) => [...c, { key: sleutel++, omschrijving: "", aantal: 1, prijs: 0 }])}>Eigen regel toevoegen</Button>
            </div>
            {kies && (
              <div className="mt-3">
                <SearchField aria-label="Filter de lijst" placeholder="Filter de lijst (model, kleur, maat of klant)…" value={zoek} onChange={setZoek} />
                <p className="mt-2 text-caption-1-regular text-text-tertiary">Klik op een artikel om het toe te voegen. Klik nog een keer voor een extra stuk.</p>
                <ul className="mt-1 max-h-72 overflow-y-auto rounded-xl border border-border-table">
                  {gevonden.length === 0 && <li className="px-3 py-4 text-center text-body-regular text-text-tertiary">Niets gevonden.</li>}
                  {gevonden.map((i) => {
                    const n = aantalInFactuur(i);
                    return (
                      <li key={i.id}>
                        <button type="button" onClick={() => {
                          const bestaand = regels.find((r) => r.itemId === i.id);
                          if (bestaand) upd(bestaand.key, { aantal: bestaand.aantal + 1 });
                          else setRegels((c) => [...c, regelVanItem(i)]);
                        }}
                          className="flex w-full cursor-pointer items-center gap-2.5 border-b border-border-table px-3 py-2 text-start outline-none last:border-0 hover:bg-background-secondary-default focus-visible:bg-background-secondary-default">
                          <Swatch kleur={i.kleur} />
                          <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{itemName(i)} <span className="text-text-tertiary">· {i.klant}</span></span>
                          {n > 0 && <Chip color="lime" variant="caption">{n} op factuur</Chip>}
                          <span className="tabular text-caption-1-regular text-text-tertiary">{srd2(i.verkoop)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {regels.length > 0 && (
            <ul className="flex flex-col">
              {regels.map((r) => (
                <li key={r.key} className="flex flex-wrap items-center gap-3 border-b border-border-table py-2.5">
                  <Input aria-label="Omschrijving" size="small" value={r.omschrijving} onChange={(v) => upd(r.key, { omschrijving: v })} className="min-w-0 flex-1 basis-40" autoComplete="off" />
                  <NumberField aria-label="Aantal" size="small" minValue={1} value={r.aantal} onChange={(v) => upd(r.key, { aantal: Number.isNaN(v) ? 1 : v })} className="w-28" />
                  <NumberField aria-label="Prijs per stuk" size="small" hideSteppers minValue={0} value={r.prijs} onChange={(v) => upd(r.key, { prijs: Number.isNaN(v) ? 0 : v })} className="w-28" />
                  <span className="tabular w-28 text-end text-body-medium text-text-primary">{srd2(r.aantal * r.prijs)}</span>
                  <Button variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Regel verwijderen" onClick={() => setRegels((c) => c.filter((x) => x.key !== r.key))} />
                </li>
              ))}
            </ul>
          )}

          <div className="grid items-end gap-3 sm:grid-cols-2">
            <Switch isSelected={onderwijs} onChange={(v) => { setOnderwijs(v); setBtw(v ? 0 : 10); }}>Onderwijsinstelling (vrijgesteld van BTW)</Switch>
            <NumberField label="BTW-percentage" minValue={0} maxValue={100} hideSteppers value={btw} isDisabled={onderwijs} onChange={(v) => setBtw(Number.isNaN(v) ? 0 : v)} />
          </div>
          <Textarea label="Tekst naast het totaal" rows={3} value={opmerking} onChange={setOpmEdit} />

          <div className="flex flex-col items-end gap-0.5 text-body-regular text-text-secondary">
            <span>Bedrag excl. BTW <span className="tabular text-text-primary">{srd2(t.excl)}</span></span>
            <span>BTW {String(btw).replace(".", ",")}% <span className="tabular text-text-primary">{srd2(t.btw)}</span></span>
            <span className="tabular text-headline-semibold text-text-primary">Te betalen {srd2(t.totaal)}</span>
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button isDisabled={!geldig || bezig} onClick={save}>{bezig ? "Bezig…" : "Factuur maken"}</Button>
      </ModalFooter>
    </Modal>
  );
}
