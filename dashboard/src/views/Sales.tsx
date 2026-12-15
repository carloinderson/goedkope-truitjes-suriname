import { useMemo, useState } from "react";
import { RiArrowGoBackLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { SearchField } from "@/components/base/search-field/search-field";
import { toast } from "@/components/base/toast/toast";
import { api, dayKey, dayLabel, parseDate, srd, timeLabel, type Sale } from "@/lib";
import type { Data } from "@/App";
import { Swatch } from "@/views/shared";

export function Sales({ data }: { data: Data }) {
  const { sales, reload } = data;
  const [q, setQ] = useState("");
  const [annuleer, setAnnuleer] = useState<Sale | null>(null);

  const groups = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = sales.filter((s) => !t || `${s.id} ${s.betaalwijze} ${s.verkoper} ${s.klant_naam} ${s.telefoon} ${s.regels.map((l) => `${l.model} ${l.kleur} ${l.maat}`).join(" ")}`.toLowerCase().includes(t));
    const map = new Map<string, Sale[]>();
    for (const s of list) { const k = dayKey(parseDate(s.created_at)); map.set(k, [...(map.get(k) ?? []), s]); }
    return [...map.entries()];
  }, [sales, q]);

  async function doAnnuleer() {
    if (!annuleer) return;
    try { await api(`/sales/${annuleer.id}/annuleer`, { body: {} }); await reload(); toast.success(`Verkoop #${annuleer.id} geannuleerd, voorraad teruggezet`); }
    catch (e) { toast.error((e as Error).message); }
    setAnnuleer(null);
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="rise flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-title-2-semibold text-text-primary">Verkopen</h1>
        <SearchField aria-label="Zoek in verkopen" placeholder="Zoek op nummer, kleur, medewerker…" value={q} onChange={setQ} className="w-full sm:w-80" />
      </header>

      {groups.length === 0 && <p className="sheet p-8 text-center text-body-regular text-text-tertiary">Geen verkopen gevonden.</p>}
      {groups.map(([k, list], gi) => {
        const live = list.filter((s) => !s.geannuleerd);
        return (
          <section key={k} className="sheet rise overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-border-table bg-background-secondary-default px-4 py-3">
              <h2 className="text-headline-semibold text-text-primary capitalize">{dayLabel(parseDate(list[0].created_at))}</h2>
              <span className="tabular text-body-medium text-text-secondary">{live.length} verkopen · <b className="font-semibold text-text-primary">{srd(live.reduce((t, s) => t + s.totaal, 0))}</b></span>
            </div>
            <ul>
              {list.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-table px-4 py-3 last:border-0" style={{ opacity: s.geannuleerd ? 0.55 : 1 }}>
                  <div className="w-16"><div className="tabular text-body-medium text-text-primary">#{s.id}</div><div className="tabular text-caption-1-regular text-text-tertiary">{timeLabel(parseDate(s.created_at))}</div></div>
                  <div className="min-w-0 flex-1 basis-56">
                    {s.regels.map((l) => (
                      <div key={l.id} className="flex items-center gap-2 text-body-regular text-text-primary"><Swatch kleur={l.kleur} size={14} /><span className="truncate">{l.aantal}× {l.model} · {l.kleur} · {l.maat}</span></div>
                    ))}
                    <div className="text-caption-1-regular text-text-tertiary">{[s.klant_naam, s.telefoon, s.verkoper && `door ${s.verkoper}`].filter(Boolean).join(" · ")}</div>
                  </div>
                  {s.geannuleerd ? <Chip color="rose" variant="caption">geannuleerd</Chip> : <Chip color="soft" variant="caption">{s.betaalwijze}</Chip>}
                  <div className="w-24 text-end"><div className="tabular text-body-medium text-text-primary" style={{ textDecoration: s.geannuleerd ? "line-through" : undefined }}>{srd(s.totaal)}</div>{!s.geannuleerd && <div className="tabular text-caption-1-regular text-text-tertiary">winst {srd(s.winst)}</div>}</div>
                  <Button variant="ghost" size="small" iconOnly leadingIcon={RiArrowGoBackLine} aria-label={`Verkoop ${s.id} annuleren`} disabled={!!s.geannuleerd} onClick={() => setAnnuleer(s)} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {annuleer && (
        <Modal isOpen onOpenChange={(o) => !o && setAnnuleer(null)} size="sm">
          <ModalHeader title={`Verkoop #${annuleer.id} annuleren?`} description={`De ${annuleer.regels.reduce((t, l) => t + l.aantal, 0)} stuks komen terug op voorraad en de omzet van ${srd(annuleer.totaal)} vervalt.`} tone="danger" />
          <ModalFooter>
            <Button variant="secondary" onClick={() => setAnnuleer(null)}>Nee, laten staan</Button>
            <Button variant="danger" onClick={doAnnuleer}>Ja, annuleren</Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
}
