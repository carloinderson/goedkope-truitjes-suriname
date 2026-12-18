import { useCallback, useEffect, useMemo, useState } from "react";
import { RiDashboard3Line, RiLogoutBoxRLine, RiShoppingBag3Line, RiMailLine, RiFileTextLine, RiPriceTag3Line, RiReceiptLine, RiStore2Line } from "@remixicon/react";
import { Toaster } from "@/components/base/toast/toast";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { Button } from "@/components/base/buttons/button";
import { Avatar } from "@/components/base/avatar/avatar";
import { cx } from "@/utils/cx";
import { api, setUnauthorizedHandler, type Item, type Order, type Sale } from "@/lib";
import { Login } from "@/views/Login";
import { Overview } from "@/views/Overview";
import { Stock } from "@/views/Stock";
import { Kassa } from "@/views/Kassa";
import { Sales } from "@/views/Sales";
import { Orders } from "@/views/Orders";
import { Aanvragen } from "@/views/Aanvragen";
import { Invoices } from "@/views/Invoices";

type Tab = "overzicht" | "voorraad" | "kassa" | "bestellingen" | "aanvragen" | "facturen" | "verkopen";
const NAV: { id: Tab; label: string; icon: typeof RiDashboard3Line }[] = [
  { id: "overzicht", label: "Overzicht", icon: RiDashboard3Line },
  { id: "voorraad", label: "Voorraad", icon: RiStore2Line },
  { id: "kassa", label: "Kassa", icon: RiPriceTag3Line },
  { id: "bestellingen", label: "Bestellingen", icon: RiShoppingBag3Line },
  { id: "aanvragen", label: "Aanvragen", icon: RiMailLine },
  { id: "facturen", label: "Facturen", icon: RiFileTextLine },
  { id: "verkopen", label: "Verkopen", icon: RiReceiptLine },
];

export type Maand = { ym: string; omzet: number; aantal: number };
export type Data = { items: Item[]; sales: Sale[]; orders: Order[]; maanden: Maand[]; reload: () => Promise<void> };

export function App() {
  const [naam, setNaam] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "overzicht");
  const [items, setItems] = useState<Item[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [maanden, setMaanden] = useState<Maand[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => setNaam(null));
    api<{ naam: string }>("/me").then((m) => setNaam(m.naam)).catch(() => setNaam(null));
  }, []);

  const reload = useCallback(async () => {
    const [i, s, m, o] = await Promise.all([api<Item[]>("/items"), api<Sale[]>("/sales?limit=1000"), api<Maand[]>("/stats/maanden"), api<Order[]>("/orders")]);
    setItems(i);
    setSales(s);
    setMaanden(m);
    setOrders(o);
    setLoaded(true);
  }, []);

  useEffect(() => { if (naam) reload().catch(() => setLoaded(true)); }, [naam, reload]);
  useEffect(() => {
    const onHash = () => { const h = location.hash.slice(1) as Tab; if (NAV.some((n) => n.id === h)) setTab(h); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const go = (t: Tab) => { setTab(t); history.replaceState(null, "", `#${t}`); window.scrollTo({ top: 0 }); };

  const data = useMemo<Data>(() => ({ items, sales, orders, maanden, reload }), [items, sales, orders, maanden, reload]);

  if (naam === undefined) return null;
  if (!naam) return (<><Login onLogin={setNaam} /><Toaster /></>);

  const logout = async () => { await api("/logout", { method: "POST", body: {} }); setNaam(null); setLoaded(false); };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* Zijbalk (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-e border-border-table bg-background-primary-default p-4 lg:flex">
        <div className="flex items-center gap-3 px-2 pt-2">
          <img src="/favicon.png" alt="" className="size-11 rounded-xl" />
          <div className="text-headline-semibold text-text-primary">Goedkope<br />Truitjes</div>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Hoofdmenu">
          {NAV.map((n) => (
            <button key={n.id} onClick={() => go(n.id)} aria-current={tab === n.id ? "page" : undefined}
              className={cx("group relative flex h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-body-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                tab === n.id ? "bg-background-tertiary-default text-text-primary" : "text-text-secondary hover:bg-background-secondary-default")}>
                            <n.icon className="size-5" aria-hidden /> {n.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <ThemeToggle appearance="sidebar-segmented" size="small" />
          <div className="flex items-center gap-3 rounded-xl border border-border-table p-2">
            <Avatar initials={naam.slice(0, 2).toUpperCase()} size="md" />
            <div className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{naam}</div>
            <Button variant="ghost" size="small" iconOnly leadingIcon={RiLogoutBoxRLine} aria-label="Uitloggen" onClick={logout} />
          </div>
        </div>
      </aside>

      <main className="min-w-0 px-4 pt-5 pb-28 sm:px-7 lg:px-10 lg:pt-8 lg:pb-12">
        {/* Kopregel (mobiel) */}
        <div className="mb-5 flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2.5">
            <img src="/favicon.png" alt="" className="size-9 rounded-lg" />
            <span className="text-headline-semibold text-text-primary">Goedkope Truitjes</span>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle collapsed />
            <Button variant="ghost" size="small" iconOnly leadingIcon={RiLogoutBoxRLine} aria-label="Uitloggen" onClick={logout} />
          </div>
        </div>
        <div className="mx-auto max-w-[1240px]">
          {tab === "overzicht" && <Overview data={data} loaded={loaded} naam={naam} go={go} />}
          {tab === "voorraad" && <Stock data={data} />}
          {tab === "kassa" && <Kassa data={data} go={go} />}
          {tab === "bestellingen" && <Orders data={data} />}
          {tab === "aanvragen" && <Aanvragen />}
          {tab === "facturen" && <Invoices data={data} />}
          {tab === "verkopen" && <Sales data={data} />}
        </div>
      </main>

      {/* Onderbalk (mobiel) */}
      <nav aria-label="Hoofdmenu" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t border-border-table bg-background-primary-default/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.map((n) => (
          <button key={n.id} onClick={() => go(n.id)} aria-current={tab === n.id ? "page" : undefined}
            className={cx("flex h-16 cursor-pointer flex-col items-center justify-center gap-1 text-caption-1-medium outline-none", tab === n.id ? "text-text-primary" : "text-text-tertiary")}>
            <span className={cx("grid h-7 w-12 place-items-center rounded-full transition-colors", tab === n.id && "bg-background-tertiary-default")}>
              <n.icon className={cx("size-5", tab === n.id && "text-text-primary")} aria-hidden />
            </span>
            {n.label}
          </button>
        ))}
      </nav>
      <Toaster position="top-end" />
    </div>
  );
}
