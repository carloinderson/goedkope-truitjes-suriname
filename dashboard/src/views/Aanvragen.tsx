import { useCallback, useEffect, useState } from "react";
import { RiCheckLine, RiMailLine, RiPhoneLine, RiWhatsappLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { toast } from "@/components/base/toast/toast";
import { api, dayLabel, parseDate, timeLabel } from "@/lib";

type Aanvraag = { id: number; created_at: string; naam: string; email: string; appnummer: string; vraag: string; afgehandeld: number };

export function Aanvragen({ onCount }: { onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<Aanvraag[] | null>(null);
  const load = useCallback(() => api<Aanvraag[]>("/aanvragen").then((r) => { setRows(r); onCount?.(r.filter((x) => !x.afgehandeld).length); }).catch((e) => toast.error((e as Error).message)), [onCount]);
  useEffect(() => { load(); }, [load]);

  async function zet(a: Aanvraag, afgehandeld: boolean) {
    try { await api(`/aanvragen/${a.id}`, { body: { afgehandeld } }); await load(); }
    catch (e) { toast.error((e as Error).message); }
  }
  const wa = (n: string) => `https://wa.me/${n.replace(/\D/g, "")}`;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-title-2-semibold text-text-primary">Aanvragen</h1>
        <p className="text-body-regular text-text-tertiary">Vragen en offerteaanvragen uit het formulier op goedkopetruitjes.com.</p>
      </header>
      {rows === null ? null : rows.length === 0 ? (
        <p className="sheet p-10 text-center text-body-regular text-text-tertiary">Nog geen aanvragen.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((a) => (
            <article key={a.id} className={`sheet flex flex-col gap-3 p-4 ${a.afgehandeld ? "opacity-60" : ""}`}>
              <div>
                <h3 className="truncate text-headline-semibold text-text-primary">{a.naam}</h3>
                <span className="tabular text-caption-1-regular text-text-tertiary">#{a.id} · {dayLabel(parseDate(a.created_at))} {timeLabel(parseDate(a.created_at))}</span>
              </div>
              <p className="whitespace-pre-wrap text-body-regular text-text-primary">{a.vraag}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption-1-regular text-text-secondary">
                <a href={`tel:${a.appnummer}`} className="inline-flex items-center gap-1 hover:underline"><RiPhoneLine className="size-3.5" aria-hidden />{a.appnummer}</a>
                <a href={`mailto:${a.email}`} className="inline-flex items-center gap-1 hover:underline"><RiMailLine className="size-3.5" aria-hidden />{a.email}</a>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="small" leadingIcon={RiWhatsappLine} onClick={() => window.open(wa(a.appnummer), "_blank", "noopener")}>App</Button>
                <Button variant="secondary" size="small" leadingIcon={RiCheckLine} onClick={() => zet(a, !a.afgehandeld)}>{a.afgehandeld ? "Weer openen" : "Afgehandeld"}</Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
