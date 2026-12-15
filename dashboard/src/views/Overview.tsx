import { useMemo, useState } from "react";
import { RiAddLine, RiBox3Line, RiLineChartLine, RiMoneyDollarCircleLine, RiPriceTag3Line } from "@remixicon/react";
import { StatCards, type Stat } from "@/components/application/dashboard/stat-cards";
import { RevenueChartCard, type RevenuePoint } from "@/components/application/dashboard/revenue-chart-card";
import { OrdersChartCard, type OrdersPoint } from "@/components/application/dashboard/orders-chart-card";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Meter } from "@/components/base/meter/meter";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { addDays, dayLabel, itemName, num, parseDate, srd, startOfDay, timeLabel, type Item, type Sale } from "@/lib";
import type { Data } from "@/App";
import { Swatch } from "@/views/shared";

type Periode = "1" | "7" | "30";
const PERIODE_LABEL: Record<Periode, string> = { "1": "vandaag", "7": "afgelopen 7 dagen", "30": "afgelopen 30 dagen" };
const MONTHS = ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"];

function delta(cur: number, prev: number): Pick<Stat, "delta" | "deltaColor"> {
  if (!prev && !cur) return { delta: "0%", deltaColor: "neutral" };
  if (!prev) return { delta: "nieuw", deltaColor: "lime" };
  const p = ((cur - prev) / prev) * 100;
  if (Math.abs(p) < 0.5) return { delta: "0%", deltaColor: "neutral" };
  return { delta: `${p > 0 ? "+" : "−"}${Math.abs(p).toFixed(0)}%`, deltaColor: p > 0 ? "lime" : "rose" };
}

export function Overview({ data, loaded, go }: { data: Data; loaded: boolean; naam: string; go: (t: "kassa" | "voorraad" | "verkopen" | "bestellingen") => void }) {
  const [periode, setPeriode] = useState<Periode>("7");
  const { items, sales, maanden, orders } = data;
  const openOrders = orders.filter((o) => o.status === "besteld" || o.status === "klaar").length;

  const m = useMemo(() => {
    const live = sales.filter((s) => !s.geannuleerd).map((s) => ({ ...s, d: parseDate(s.created_at) }));
    const today = startOfDay(new Date());
    const n = Number(periode);
    const from = addDays(today, -(n - 1));
    const prevFrom = addDays(from, -n);
    const cur = live.filter((s) => s.d >= from && s.d < addDays(today, 1));
    const prev = live.filter((s) => s.d >= prevFrom && s.d < from);
    const sum = (a: typeof live, f: (s: Sale) => number) => a.reduce((t, s) => t + f(s), 0);

    const pay = new Map<string, number>();
    for (const s of cur) pay.set(s.betaalwijze, (pay.get(s.betaalwijze) ?? 0) + s.totaal);
    const top = new Map<number, { item_id: number; aantal: number; omzet: number; l: Sale["regels"][number] }>();
    for (const s of cur) for (const l of s.regels) {
      const e = top.get(l.item_id) ?? { item_id: l.item_id, aantal: 0, omzet: 0, l };
      e.aantal += l.aantal; e.omzet += l.aantal * l.prijs; top.set(l.item_id, e);
    }
    return {
      omzet: sum(cur, (s) => s.totaal), omzetPrev: sum(prev, (s) => s.totaal),
      winst: sum(cur, (s) => s.winst), winstPrev: sum(prev, (s) => s.winst),
      pay: [...pay.entries()].sort((a, b) => b[1] - a[1]),
      top: [...top.values()].sort((a, b) => b.aantal - a.aantal).slice(0, 5),
      recent: live.slice(0, 6),
    };
  }, [sales, periode]);

  const inv = useMemo(() => {
    const totaal = items.reduce((t, i) => t + i.voorraad, 0);
    const waardeInkoop = items.reduce((t, i) => t + i.voorraad * i.inkoop, 0);
    const waardeVerkoop = items.reduce((t, i) => t + i.voorraad * i.verkoop, 0);
    const perKlant = new Map<string, { stuks: number; waarde: number }>();
    for (const i of items) {
      const k = perKlant.get(i.klant) ?? { stuks: 0, waarde: 0 };
      k.stuks += i.voorraad; k.waarde += i.voorraad * i.verkoop; perKlant.set(i.klant, k);
    }
    const low = items.filter((i) => i.voorraad <= i.minimum).sort((a, b) => a.voorraad / (a.minimum || 1) - b.voorraad / (b.minimum || 1));
    return { totaal, waardeInkoop, waardeVerkoop, klanten: [...perKlant.entries()].sort((a, b) => b[1].stuks - a[1].stuks), low, uit: items.filter((i) => i.voorraad === 0).length };
  }, [items]);

  // Maanddata voor de grafiekkaarten: dit jaar tegenover vorig jaar
  const { omzetJaar, verkopenJaar } = useMemo(() => {
    const jaar = new Date().getFullYear();
    const by = new Map(maanden.map((x) => [x.ym, x]));
    const val = (jr: number, i: number, k: "omzet" | "aantal") => by.get(`${jr}-${String(i + 1).padStart(2, "0")}`)?.[k] ?? 0;
    return {
      omzetJaar: MONTHS.map((label, i): RevenuePoint => ({ label, current: val(jaar, i, "omzet"), previous: val(jaar - 1, i, "omzet") })),
      verkopenJaar: MONTHS.map((label, i): OrdersPoint => ({ label, current: val(jaar, i, "aantal"), previous: val(jaar - 1, i, "aantal") })),
    };
  }, [maanden]);

  const stats: Stat[] = [
    { icon: RiBox3Line, tone: "blue", label: "Op voorraad", value: `${num(inv.totaal)} stuks`, delta: inv.uit ? `${inv.uit} uitverkocht` : "alles op voorraad", deltaColor: inv.uit ? "rose" : "lime", trend: "down", caption: `${items.length} artikelen` },
    { icon: RiPriceTag3Line, tone: "purple", label: "Voorraadwaarde", value: srd(inv.waardeVerkoop), delta: `${srd(inv.waardeVerkoop - inv.waardeInkoop)} winst`, deltaColor: "lime", trend: "up", caption: "tegen verkoopprijs" },
    { icon: RiMoneyDollarCircleLine, tone: "emerald", label: "Omzet", value: srd(m.omzet), ...delta(m.omzet, m.omzetPrev), caption: "t.o.v. vorige periode" },
    { icon: RiLineChartLine, tone: "orange", label: "Winst", value: srd(m.winst), ...delta(m.winst, m.winstPrev), caption: "t.o.v. vorige periode" },
  ];

  if (!loaded) return <div className="grid gap-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-32 w-full" /><Skeleton className="h-80 w-full" /></div>;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-2-semibold text-text-primary">Overzicht</h1>
          <p className="text-body-regular text-text-tertiary first-letter:uppercase">{new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl aria-label="Periode" selectedKeys={[periode]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setPeriode(String(v) as Periode); }}>
            <SegmentedControlItem id="1">Vandaag</SegmentedControlItem>
            <SegmentedControlItem id="7">7 dagen</SegmentedControlItem>
            <SegmentedControlItem id="30">30 dagen</SegmentedControlItem>
          </SegmentedControl>
          {openOrders > 0 && <Button variant="secondary" onClick={() => go("bestellingen")}>{openOrders} open {openOrders === 1 ? "bestelling" : "bestellingen"}</Button>}
          <Button leadingIcon={RiAddLine} onClick={() => go("kassa")}>Nieuwe verkoop</Button>
        </div>
      </header>

      <StatCards variant="footer" stats={stats} />

      <div className="grid gap-5 lg:grid-cols-2">
        <RevenueChartCard data={omzetJaar} title="Omzet dit jaar" />
        <OrdersChartCard data={verkopenJaar} title="Verkopen dit jaar" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="tile p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-headline-semibold text-text-primary">Bijna op</h2>
            <Button variant="ghost" size="small" onClick={() => go("voorraad")}>Bekijk alles</Button>
          </div>
          {inv.low.length === 0 ? <p className="py-6 text-body-regular text-text-tertiary">Alles ruim op voorraad.</p> : (
            <ul>{inv.low.slice(0, 6).map((i) => <LowRow key={i.id} i={i} />)}</ul>
          )}
        </section>

        <section className="tile p-4">
          <h2 className="mb-2 text-headline-semibold text-text-primary">Bestsellers <span className="text-body-regular text-text-tertiary">· {PERIODE_LABEL[periode]}</span></h2>
          {m.top.length === 0 ? <p className="py-6 text-body-regular text-text-tertiary">Nog niets verkocht in deze periode.</p> : (
            <ol>
              {m.top.map((t) => (
                <li key={t.item_id} className="flex items-center gap-3 border-b border-border-table py-2.5 last:border-0">
                  <Swatch kleur={t.l.kleur} />
                  <div className="min-w-0 flex-1"><div className="truncate text-body-medium text-text-primary">{itemName(t.l)}</div><div className="text-caption-1-regular text-text-tertiary">{t.l.klant}</div></div>
                  <div className="text-end"><div className="tabular text-body-medium text-text-primary">{t.aantal}×</div><div className="tabular text-caption-1-regular text-text-tertiary">{srd(t.omzet)}</div></div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="tile p-4">
          <h2 className="mb-3 text-headline-semibold text-text-primary">Betaalwijze <span className="text-body-regular text-text-tertiary">· {PERIODE_LABEL[periode]}</span></h2>
          {m.pay.length === 0 ? <p className="py-6 text-body-regular text-text-tertiary">Nog geen verkopen in deze periode.</p> : (
            <div className="flex flex-col gap-4">
              {m.pay.map(([k, v]) => (
                <Meter key={k} label={k} value={v} minValue={0} maxValue={m.omzet || 1} formatOptions={{ style: "percent", maximumFractionDigits: 0 }} description={srd(v)} />
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.5fr]">
        <section className="sheet p-4">
          <h2 className="mb-2 text-headline-semibold text-text-primary">Voorraad per klant</h2>
          <Table aria-label="Voorraad per klant" size="sm">
            <TableHeader><TableColumn isRowHeader>Klant</TableColumn><TableColumn>Stuks</TableColumn><TableColumn>Waarde</TableColumn></TableHeader>
            <TableBody items={inv.klanten.map(([k, v]) => ({ id: k, k, ...v }))}>
              {(r) => <TableRow id={r.id}><TableCell>{r.k}</TableCell><TableCell><span className="tabular">{num(r.stuks)}</span></TableCell><TableCell><span className="tabular">{srd(r.waarde)}</span></TableCell></TableRow>}
            </TableBody>
          </Table>
        </section>

        <section className="sheet p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-headline-semibold text-text-primary">Laatste verkopen</h2>
            <Button variant="ghost" size="small" onClick={() => go("verkopen")}>Alle verkopen</Button>
          </div>
          <Table aria-label="Laatste verkopen" size="sm">
            <TableHeader><TableColumn isRowHeader>Nr.</TableColumn><TableColumn>Tijd</TableColumn><TableColumn>Artikelen</TableColumn><TableColumn>Betaling</TableColumn><TableColumn>Totaal</TableColumn></TableHeader>
            <TableBody items={m.recent} renderEmptyState={() => <div className="py-8 text-center text-body-regular text-text-tertiary">Nog geen verkopen. Open de kassa voor de eerste.</div>}>
              {(s) => (
                <TableRow id={s.id}>
                  <TableCell><span className="tabular">#{s.id}</span></TableCell>
                  <TableCell><span className="tabular">{dayLabel(parseDate(s.created_at))} {timeLabel(parseDate(s.created_at))}</span></TableCell>
                  <TableCell><span className="block max-w-[26ch] truncate">{s.regels.map((l) => `${l.aantal}× ${l.model} ${l.kleur}`).join(", ")}</span></TableCell>
                  <TableCell><Chip color="soft" variant="caption">{s.betaalwijze}</Chip></TableCell>
                  <TableCell><span className="tabular font-medium">{srd(s.totaal)}</span></TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </section>
      </div>
    </div>
  );
}

function LowRow({ i }: { i: Item }) {
  return (
    <li className="flex items-center gap-3 border-b border-border-table py-2.5 last:border-0">
      <Swatch kleur={i.kleur} />
      <div className="min-w-0 flex-1"><div className="truncate text-body-medium text-text-primary">{itemName(i)}</div><div className="text-caption-1-regular text-text-tertiary">{i.klant}</div></div>
      {i.voorraad === 0 ? <Chip color="rose" variant="caption">uitverkocht</Chip> : <Chip color="yellow" variant="caption">nog {i.voorraad}</Chip>}
    </li>
  );
}
