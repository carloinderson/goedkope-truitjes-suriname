import { useMemo, useState } from "react";
import { RiAddLine, RiCheckLine, RiDeleteBinLine, RiSubtractLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import { PAYMENTS, api, itemName, num, srd } from "@/lib";
import type { Data } from "@/App";
import { Swatch } from "@/views/shared";

type Line = { item_id: number; aantal: number; prijs: number };

export function Kassa({ data, go }: { data: Data; go: (t: "verkopen") => void }) {
  const { items, reload } = data;
  const [q, setQ] = useState("");
  const [model, setModel] = useState("__alle");
  const [cart, setCart] = useState<Line[]>([]);
  const [pay, setPay] = useState<string>("Contant");
  const [klantNaam, setKlantNaam] = useState("");
  const [telefoon, setTelefoon] = useState("");
  const [bezig, setBezig] = useState(false);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const modellen = useMemo(() => [...new Set(items.map((i) => i.model))].sort(), [items]);
  const inCart = (id: number) => cart.find((l) => l.item_id === id)?.aantal ?? 0;

  const lijst = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter((i) => (model === "__alle" || i.model === model) && (!t || `${i.model} ${i.kleur} ${i.maat} ${i.klant}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(b.voorraad > 0) - Number(a.voorraad > 0));
  }, [items, q, model]);

  const add = (id: number) => {
    const it = byId.get(id)!;
    setCart((c) => {
      const l = c.find((x) => x.item_id === id);
      if (l) return c.map((x) => (x.item_id === id ? { ...x, aantal: Math.min(it.voorraad, x.aantal + 1) } : x));
      return [...c, { item_id: id, aantal: 1, prijs: it.verkoop }];
    });
  };
  const setQty = (id: number, n: number) => setCart((c) => (n < 1 ? c.filter((l) => l.item_id !== id) : c.map((l) => (l.item_id === id ? { ...l, aantal: Math.min(byId.get(id)!.voorraad, n) } : l))));
  const setPrijs = (id: number, p: number) => setCart((c) => c.map((l) => (l.item_id === id ? { ...l, prijs: Number.isNaN(p) ? 0 : p } : l)));

  const totaal = cart.reduce((t, l) => t + l.aantal * l.prijs, 0);
  const stuks = cart.reduce((t, l) => t + l.aantal, 0);
  const winst = cart.reduce((t, l) => t + l.aantal * (l.prijs - (byId.get(l.item_id)?.inkoop ?? 0)), 0);

  async function afrekenen() {
    setBezig(true);
    try {
      const r = await api<{ id: number; totaal: number }>("/sales", { body: { regels: cart.map((l) => ({ item_id: l.item_id, aantal: l.aantal, prijs: l.prijs })), betaalwijze: pay, klant_naam: klantNaam, telefoon } });
      await reload();
      setCart([]); setKlantNaam(""); setTelefoon("");
      toast.success(`Verkoop #${r.id} vastgelegd · ${srd(r.totaal)}`, { actions: [{ label: "Bekijk", onClick: () => go("verkopen") }] });
    } catch (e) { toast.error((e as Error).message); } finally { setBezig(false); }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="rise">
        <h1 className="text-title-2-semibold text-text-primary">Kassa</h1>
        <p className="mt-2 text-body-regular text-text-secondary">Tik een truitje aan om het op de bon te zetten. De voorraad gaat vanzelf omlaag.</p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="sheet rise p-3 sm:p-4">
          <div className="mb-3 flex flex-col gap-3">
            <SearchField aria-label="Zoek een truitje" placeholder="Zoek op kleur, model, maat of klant…" value={q} onChange={setQ} />
            <div className="-mx-1 overflow-x-auto px-1 pb-1">
              <SegmentedControl aria-label="Model" selectedKeys={[model]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setModel(String(v)); }}>
                <SegmentedControlItem id="__alle">Alles</SegmentedControlItem>
                {modellen.map((m) => <SegmentedControlItem key={m} id={m}>{m}</SegmentedControlItem>)}
              </SegmentedControl>
            </div>
          </div>
          <div className="grid max-h-[68dvh] min-w-0 grid-cols-2 gap-2.5 overflow-y-auto pe-1 sm:grid-cols-3 xl:grid-cols-4">
            {lijst.map((i) => {
              const n = inCart(i.id);
              const uit = i.voorraad < 1;
              return (
                <button key={i.id} disabled={uit || n >= i.voorraad} onClick={() => add(i.id)}
                  className={cx("group relative flex cursor-pointer flex-col gap-2 rounded-2xl border p-3 text-start outline-none transition-all focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                    "border-border-table bg-background-primary-default hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:hover:shadow-none",
                    n > 0 && "border-text-primary ring-1 ring-text-primary")}>
                  <span className="flex items-center gap-1.5 text-caption-1-medium text-text-tertiary"><Swatch kleur={i.kleur} />{i.kleur}</span>
                  <div className="min-w-0">
                    <div className="truncate text-body-medium text-text-primary">{i.model} · {i.maat}</div>
                    <div className="truncate text-caption-1-regular text-text-tertiary">{i.klant}</div>
                  </div>
                  <div className="mt-auto flex items-center justify-between">
                    <span className="tabular text-body-medium text-text-primary">{srd(i.verkoop)}</span>
                    <span className={cx("tabular text-caption-1-medium", uit ? "text-(--brand-red)" : i.voorraad <= i.minimum ? "text-chart-8-active" : "text-text-tertiary")}>{uit ? "op" : `${i.voorraad} over`}</span>
                  </div>
                  {n > 0 && <span className="tabular absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-text-primary text-caption-1-semibold text-background-primary-default">{n}</span>}
                </button>
              );
            })}
            {lijst.length === 0 && <p className="col-span-full py-10 text-center text-body-regular text-text-tertiary">Geen truitjes gevonden.</p>}
          </div>
        </section>

        {/* Bon */}
        <aside className={cx("sheet rise p-4 xl:sticky xl:top-6", cart.length > 0 && "max-xl:order-first")}>
          <h2 className="mb-3 text-headline-semibold text-text-primary">Bon</h2>
          {cart.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-table p-6 text-center text-body-regular text-text-tertiary">Nog niets op de bon.</p>
          ) : (
            <ul className="flex flex-col">
              {cart.map((l) => {
                const it = byId.get(l.item_id)!;
                return (
                  <li key={l.item_id} className="flex flex-col gap-2 border-b border-border-table py-3 first:pt-0">
                    <div className="flex items-center gap-2.5">
                      <Swatch kleur={it.kleur} />
                      <div className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{itemName(it)}</div>
                      <Button variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen van de bon" onClick={() => setQty(l.item_id, 0)} />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <Button variant="secondary" size="small" iconOnly leadingIcon={RiSubtractLine} aria-label="Minder" onClick={() => setQty(l.item_id, l.aantal - 1)} />
                        <span className="tabular w-7 text-center text-body-medium text-text-primary">{l.aantal}</span>
                        <Button variant="secondary" size="small" iconOnly leadingIcon={RiAddLine} aria-label="Meer" disabled={l.aantal >= it.voorraad} onClick={() => setQty(l.item_id, l.aantal + 1)} />
                      </div>
                      <div className="flex items-center gap-2">
                        <NumberField aria-label="Prijs per stuk" size="small" hideSteppers minValue={0} value={l.prijs} onChange={(v) => setPrijs(l.item_id, v)} className="w-24" />
                        <span className="tabular w-20 text-end text-body-medium text-text-primary">{srd(l.aantal * l.prijs)}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-4 flex flex-col gap-3">
            <SegmentedControl aria-label="Betaalwijze" selectedKeys={[pay]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setPay(String(v)); }}>
              {PAYMENTS.map((p) => <SegmentedControlItem key={p} id={p}>{p}</SegmentedControlItem>)}
            </SegmentedControl>
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label="Naam klant (optioneel)" placeholder="Naam klant (optioneel)" value={klantNaam} onChange={setKlantNaam} autoComplete="off" />
              <Input aria-label="Telefoonnummer (optioneel)" placeholder="Telefoonnummer" type="tel" inputMode="tel" value={telefoon} onChange={setTelefoon} autoComplete="off" />
            </div>
            <div className="flex items-end justify-between border-t border-border-table pt-3">
              <div className="text-body-regular text-text-tertiary tabular">{num(stuks)} stuks{cart.length > 0 && <> · winst {srd(winst)}</>}</div>
              <div className="tabular text-title-1-semibold text-text-primary">{srd(totaal)}</div>
            </div>
            <Button size="medium" leadingIcon={RiCheckLine} disabled={!cart.length || bezig} onClick={afrekenen} className="h-12 w-full">{bezig ? "Bezig…" : "Afrekenen"}</Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
