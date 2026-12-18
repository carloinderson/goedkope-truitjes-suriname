import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RiCloseLine, RiPrinterLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { BEDRIJF } from "@/invoice-config";
import { factuurDatum, factuurNummer, factuurTotalen, srd2, type Invoice } from "@/lib";
import "@/invoice.css";

type Content = Pick<Invoice, "nummer" | "datum" | "klant_naam" | "tav" | "adres" | "telefoon" | "betaalwijze" | "btw_pct" | "opmerking" | "regels"> & { status?: Invoice["status"] };

/** De factuur zelf, in dezelfde opmaak als het voorbeeld. */
export function InvoiceSheet({ f }: { f: Content }) {
  const { excl, btw, totaal } = factuurTotalen(f);
  const d = factuurDatum(f.datum);
  return (
    <div className="inv-sheet">
      <header className="inv-head">
        <div className="inv-logo"><img src="/brand/gts-logo.png" alt="" /></div>
        <div className="inv-head-text">
          <h1 className="inv-title">FACTUUR</h1>
          <p className="inv-company">{BEDRIJF.naam}</p>
          <p className="inv-address">{BEDRIJF.adres.map((r) => <span key={r}>{r}<br /></span>)}</p>
        </div>
        <div className="inv-qr"><img src="/brand/whatsapp-qr.png" alt="" /></div>
      </header>

      <section className="inv-meta">
        <div>
          <p className="inv-label">Factuur aan</p>
          <p className="inv-strong">{f.klant_naam}</p>
          {f.tav && <p className="inv-small">T.a.v. {f.tav}</p>}
          {f.adres && <p className="inv-small">{f.adres}</p>}
          {f.telefoon && <p className="inv-small">{f.telefoon}</p>}
        </div>
        <div>
          <p className="inv-label">Factuurdatum</p>
          <p className="inv-strong">{d}</p>
          <div className="row2"><p className="inv-label">Plaats</p><p className="inv-strong">{BEDRIJF.plaats}</p></div>
        </div>
        <div>
          <p className="inv-label">Factuurnummer</p>
          <p className="inv-strong">{factuurNummer(f)}</p>
          <div className="row2"><p className="inv-label">Betaalwijze</p><p className="inv-strong">{f.betaalwijze}</p></div>
        </div>
      </section>

      <table className="inv-table">
        <thead><tr><th>Omschrijving</th><th className="c">Aantal</th><th>Prijs p/st.</th><th>Bedrag</th></tr></thead>
        <tbody>
          {f.regels.map((r, i) => (
            <tr key={i}><td>{r.omschrijving}</td><td className="c">{r.aantal}</td><td>{srd2(r.prijs)}</td><td>{srd2(r.aantal * r.prijs)}</td></tr>
          ))}
          <tr><td className="sub" colSpan={3}>Subtotaal</td><td className="sub">{srd2(excl)}</td></tr>
        </tbody>
      </table>

      <section className="inv-lower">
        <div className="inv-notes">{f.opmerking}</div>
        <div className="inv-totals">
          <div className="line"><span>Bedrag excl. BTW</span><b>{srd2(excl)}</b></div>
          <div className="line"><span>BTW {String(f.btw_pct).replace(".", ",")}%</span><b>{srd2(btw)}</b></div>
          <div className="due"><span>TE BETALEN</span><span>{srd2(totaal)}</span></div>
        </div>
      </section>

      <section className="inv-foot">
        <div>
          <p className="inv-label">Betaalgegevens</p>
          <p className="name">{BEDRIJF.naam}</p>
          <p className="bank">{BEDRIJF.bank}<br />{BEDRIJF.betaalregel}</p>
        </div>
        <div>
          <p className="sig">Met vriendelijke groet,</p>
          <p className="sig-name">{BEDRIJF.ondertekenaar}</p>
          <p className="sig-role">{BEDRIJF.functie}</p>
          <p className="sig-date">Paramaribo | {d}</p>
        </div>
      </section>
      {f.status === "geannuleerd" && <div className="inv-void">VERVALLEN</div>}
    </div>
  );
}

/** Voorbeeld op het scherm met een knop om af te drukken of als PDF op te slaan. */
export function InvoicePreview({ f, onClose }: { f: Content; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 32) / 794));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  // De bestandsnaam van de PDF komt uit de paginatitel.
  useEffect(() => {
    const oud = document.title;
    document.title = `Factuur ${factuurNummer(f)} ${f.klant_naam}`;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { document.title = oud; window.removeEventListener("keydown", esc); };
  }, [f, onClose]);

  return createPortal(
    <div className="inv-overlay" role="dialog" aria-modal="true" aria-label={`Factuur ${factuurNummer(f)}`}>
      <div className="inv-toolbar" style={{ maxWidth: 794 * zoom }}>
        <Button variant="secondary" leadingIcon={RiCloseLine} onClick={onClose}>Sluiten</Button>
        <Button leadingIcon={RiPrinterLine} onClick={() => window.print()}>Afdrukken / PDF</Button>
      </div>
      <div style={{ zoom }} className="inv-zoom"><InvoiceSheet f={f} /></div>
    </div>,
    document.body,
  );
}
