// Maakt DEMO-gegevens (verzonnen!) voor lokaal testen:  node worker/seed-demo.mjs | wrangler d1 execute ... --file=-
// Gebruik dit NIET op de echte database.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const models = [["T-shirt", 28, 55], ["Polo", 45, 90], ["Hoodie", 85, 160], ["Sporttrui", 60, 115]];
const kleuren = ["Groen", "Lichtgroen", "Rood", "Geel", "Oranje", "Blauw", "Lichtblauw", "Zwart", "Wit", "Roze", "Paars", "Turquoise"];
const maten = ["S", "M", "L", "XL"];
const klanten = ["Algemeen", "Algemeen", "School A", "School B", "Bedrijf C"];
const out = [];
let id = 0;
const items = [];
for (const [model, inkoop, verkoop] of models)
  for (const kleur of kleuren) {
    if (rnd() < 0.35) continue;
    const klant = pick(klanten);
    for (const maat of maten) {
      if (rnd() < 0.2) continue;
      id++;
      const voorraad = Math.floor(rnd() * rnd() * 40);
      items.push({ id, inkoop, verkoop, voorraad });
      out.push(`INSERT INTO items (id,model,kleur,maat,klant,inkoop,verkoop,voorraad,minimum) VALUES (${id},'${model}','${kleur}','${maat}','${klant}',${inkoop},${verkoop},${voorraad},6);`);
    }
  }
const pay = ["Contant", "Contant", "Contant", "Pin", "Mope", "Overschrijving"];
const who = ["Latrell", "Carlo", "Mara"];
let sid = 0;
for (let d = 45; d >= 0; d--) {
  const n = Math.floor(2 + rnd() * 9);
  for (let k = 0; k < n; k++) {
    sid++;
    const lines = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick(items)).map((it) => ({ it, q: 1 + Math.floor(rnd() * 3) }));
    const totaal = lines.reduce((s, l) => s + l.it.verkoop * l.q, 0);
    const winst = lines.reduce((s, l) => s + (l.it.verkoop - l.it.inkoop) * l.q, 0);
    const hh = String(9 + Math.floor(rnd() * 9)).padStart(2, "0");
    out.push(`INSERT INTO sales (id,created_at,betaalwijze,totaal,winst,verkoper) VALUES (${sid},datetime('now','-${d} days','start of day','+${hh} hours','+${Math.floor(rnd()*59)} minutes'),'${pick(pay)}',${totaal},${winst},'${pick(who)}');`);
    for (const l of lines) out.push(`INSERT INTO sale_lines (sale_id,item_id,aantal,prijs,inkoop) VALUES (${sid},${l.it.id},${l.q},${l.it.verkoop},${l.it.inkoop});`);
  }
}
console.log(out.join("\n"));
