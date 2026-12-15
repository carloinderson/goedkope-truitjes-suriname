import { useMemo, useState } from "react";
import { RiAddLine, RiArchiveLine, RiEditLine, RiStackLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { Switch } from "@/components/base/switch/switch";
import { MODELS, SIZES, api, itemName, num, srd, type Item } from "@/lib";
import type { Data } from "@/App";
import { Swatch } from "@/views/shared";

const ALLE = "__alle";
const uniq = (a: string[]) => [...new Set(a)].sort((x, y) => x.localeCompare(y, "nl"));

export function Stock({ data }: { data: Data }) {
  const { items, reload } = data;
  const [q, setQ] = useState("");
  const [model, setModel] = useState(ALLE);
  const [klant, setKlant] = useState(ALLE);
  const [alleenLaag, setAlleenLaag] = useState(false);
  const [edit, setEdit] = useState<Item | "nieuw" | null>(null);
  const [adjust, setAdjust] = useState<Item | null>(null);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter((i) =>
      (model === ALLE || i.model === model) && (klant === ALLE || i.klant === klant) && (!alleenLaag || i.voorraad <= i.minimum) &&
      (!t || `${i.model} ${i.kleur} ${i.maat} ${i.klant}`.toLowerCase().includes(t)));
  }, [items, q, model, klant, alleenLaag]);

  const totaal = rows.reduce((t, i) => t + i.voorraad, 0);
  const waarde = rows.reduce((t, i) => t + i.voorraad * i.verkoop, 0);

  return (
    <div className="flex flex-col gap-5">
      <header className="rise flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-title-2-semibold text-text-primary">Voorraad</h1>
          <p className="mt-2 text-body-regular text-text-secondary tabular"><b className="font-semibold text-text-primary">{num(totaal)}</b> stuks in {rows.length} artikelen · verkoopwaarde {srd(waarde)}</p>
        </div>
        <Button leadingIcon={RiAddLine} onClick={() => setEdit("nieuw")}>Nieuw artikel</Button>
      </header>

      <div className="sheet rise p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <SearchField aria-label="Zoek in voorraad" placeholder="Zoek op kleur, model, maat of klant…" value={q} onChange={setQ} className="min-w-56 flex-1" />
          <Select aria-label="Model" selectedKey={model} onSelectionChange={(k) => setModel(String(k))}>
            <SelectItem id={ALLE}>Alle modellen</SelectItem>
            {uniq(items.map((i) => i.model)).map((m) => <SelectItem key={m} id={m}>{m}</SelectItem>)}
          </Select>
          <Select aria-label="Klant" selectedKey={klant} onSelectionChange={(k) => setKlant(String(k))}>
            <SelectItem id={ALLE}>Alle klanten</SelectItem>
            {uniq(items.map((i) => i.klant)).map((m) => <SelectItem key={m} id={m}>{m}</SelectItem>)}
          </Select>
          <Switch isSelected={alleenLaag} onChange={setAlleenLaag}>Alleen bijna op</Switch>
        </div>

        <Table aria-label="Voorraad" size="md">
          <TableHeader>
            <TableColumn isRowHeader>Artikel</TableColumn>
            <TableColumn>Klant</TableColumn>
            <TableColumn>Inkoop</TableColumn>
            <TableColumn>Verkoop</TableColumn>
            <TableColumn>Voorraad</TableColumn>
            <TableColumn>{" "}</TableColumn>
          </TableHeader>
          <TableBody items={rows} renderEmptyState={() => <div className="py-10 text-center text-body-regular text-text-tertiary">Geen artikelen gevonden.</div>}>
            {(i) => (
              <TableRow id={i.id}>
                <TableCell><div className="flex items-center gap-3"><Swatch kleur={i.kleur} /><span className="text-body-medium text-text-primary whitespace-nowrap">{itemName(i)}</span></div></TableCell>
                <TableCell><span className="whitespace-nowrap">{i.klant}</span></TableCell>
                <TableCell><span className="tabular">{srd(i.inkoop)}</span></TableCell>
                <TableCell><span className="tabular">{srd(i.verkoop)}</span></TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="tabular w-7 text-body-medium text-text-primary">{i.voorraad}</span>
                    {i.voorraad === 0 ? <Chip color="rose" variant="caption">uitverkocht</Chip> : i.voorraad <= i.minimum ? <Chip color="yellow" variant="caption">bijna op</Chip> : null}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="secondary" size="small" leadingIcon={RiStackLine} className="max-xl:hidden" onClick={() => setAdjust(i)}>Bijboeken</Button>
                    <Button variant="secondary" size="small" iconOnly leadingIcon={RiStackLine} aria-label={`${itemName(i)} bijboeken`} className="xl:hidden" onClick={() => setAdjust(i)} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiEditLine} aria-label={`${itemName(i)} bewerken`} onClick={() => setEdit(i)} />
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {edit && <ItemModal key={edit === "nieuw" ? "n" : edit.id} item={edit === "nieuw" ? null : edit} items={items} onClose={() => setEdit(null)} onDone={reload} />}
      {adjust && <AdjustModal item={adjust} onClose={() => setAdjust(null)} onDone={reload} />}
    </div>
  );
}

function ItemModal({ item, items, onClose, onDone }: { item: Item | null; items: Item[]; onClose: () => void; onDone: () => Promise<void> }) {
  const [f, setF] = useState({
    model: item?.model ?? "T-shirt", kleur: item?.kleur ?? "", maat: item?.maat ?? "M", klant: item?.klant ?? "Algemeen",
    inkoop: item?.inkoop ?? 0, verkoop: item?.verkoop ?? 0, voorraad: item?.voorraad ?? 0, minimum: item?.minimum ?? 5,
  });
  const [bezig, setBezig] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const klanten = uniq(["Algemeen", ...items.map((i) => i.klant)]);
  const kleuren = uniq(items.map((i) => i.kleur));
  const geldig = f.kleur.trim() && f.maat.trim() && f.model.trim();

  async function save() {
    setBezig(true);
    try {
      if (item) await api(`/items/${item.id}`, { method: "PUT", body: f });
      else await api("/items", { body: f });
      await onDone();
      toast.success(item ? "Artikel bijgewerkt" : "Artikel toegevoegd");
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBezig(false); }
  }
  async function archive() {
    if (!item || !confirm(`${itemName(item)} verwijderen uit de lijst? De verkoopgeschiedenis blijft bewaard.`)) return;
    try { await api(`/items/${item.id}`, { method: "DELETE" }); await onDone(); toast.success("Artikel verwijderd"); onClose(); }
    catch (e) { toast.error((e as Error).message); }
  }

  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()} size="md">
      <ModalHeader title={item ? "Artikel bewerken" : "Nieuw artikel"} description="Elke combinatie van model, kleur en maat is een eigen artikel." />
      <ModalBody>
        <form className="grid grid-cols-2 gap-3 py-2" onSubmit={(e) => { e.preventDefault(); if (geldig) save(); }}>
          <Select label="Model" selectedKey={f.model} onSelectionChange={(k) => set("model", String(k))} className="w-full" triggerClassName="w-full">
            {uniq([...MODELS, ...items.map((i) => i.model)]).map((m) => <SelectItem key={m} id={m}>{m}</SelectItem>)}
          </Select>
          <Select label="Maat" selectedKey={f.maat} onSelectionChange={(k) => set("maat", String(k))} className="w-full" triggerClassName="w-full">
            {uniq([...SIZES, f.maat]).sort((a, b) => SIZES.indexOf(a) - SIZES.indexOf(b)).map((m) => <SelectItem key={m} id={m}>{m}</SelectItem>)}
          </Select>
          <div className="col-span-2 sm:col-span-1">
            <Input label="Kleur" value={f.kleur} onChange={(v) => set("kleur", v)} placeholder="Bijv. Lichtgroen" isRequired hint={kleuren.length ? `Bestaand: ${kleuren.slice(0, 6).join(", ")}` : undefined} />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <Input label="Klant of school" value={f.klant} onChange={(v) => set("klant", v)} hint={klanten.length > 1 ? `Bestaand: ${klanten.slice(0, 4).join(", ")}` : "Bijv. de naam van de school"} />
          </div>
          <NumberField label="Inkoopprijs (SRD)" value={f.inkoop} onChange={(v) => set("inkoop", Number.isNaN(v) ? 0 : v)} minValue={0} hideSteppers />
          <NumberField label="Verkoopprijs (SRD)" value={f.verkoop} onChange={(v) => set("verkoop", Number.isNaN(v) ? 0 : v)} minValue={0} hideSteppers />
          {!item && <NumberField label="Beginvoorraad" value={f.voorraad} onChange={(v) => set("voorraad", Number.isNaN(v) ? 0 : v)} minValue={0} />}
          <NumberField label="Melden bij minder dan" value={f.minimum} onChange={(v) => set("minimum", Number.isNaN(v) ? 0 : v)} minValue={0} />
          <button type="submit" hidden />
        </form>
      </ModalBody>
      <ModalFooter>
        {item && <Button variant="danger" leadingIcon={RiArchiveLine} className="sm:me-auto" onClick={archive}>Verwijderen</Button>}
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!geldig || bezig} onClick={save}>{bezig ? "Bezig…" : "Opslaan"}</Button>
      </ModalFooter>
    </Modal>
  );
}

function AdjustModal({ item, onClose, onDone }: { item: Item; onClose: () => void; onDone: () => Promise<void> }) {
  const [delta, setDelta] = useState(10);
  const [reden, setReden] = useState("Nieuwe levering");
  const [bezig, setBezig] = useState(false);
  const nieuw = item.voorraad + (Number.isNaN(delta) ? 0 : delta);

  async function save() {
    setBezig(true);
    try {
      await api(`/items/${item.id}/adjust`, { body: { delta, reden } });
      await onDone();
      toast.success(`Voorraad bijgewerkt: nu ${nieuw}`);
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBezig(false); }
  }

  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()} size="sm">
      <ModalHeader title="Voorraad bijboeken" description={itemName(item)} />
      <ModalBody>
        <div className="flex flex-col gap-3 py-2">
          <NumberField label="Aantal (gebruik min voor afboeken)" value={delta} onChange={setDelta} />
          <Input label="Reden" value={reden} onChange={setReden} hint="Bijv. nieuwe levering, telling, beschadigd" />
          <p className="tabular text-body-medium text-text-secondary">Nu {item.voorraad} → straks <b className={nieuw < 0 ? "text-(--brand-red)" : "text-text-primary"}>{nieuw}</b></p>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={bezig || !delta || nieuw < 0} onClick={save}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}
