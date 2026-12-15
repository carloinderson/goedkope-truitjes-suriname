# Teamdashboard – Goedkope Truitjes Suriname

Voorraad, kassa, omzet en winst voor het team. React + BoardUI (Tailwind v4) en een
Cloudflare Worker met een D1-database. Aparte app naast de klantensite.

Schermen: **Overzicht** (voorraad, omzet, winst, bestsellers, bijna-op), **Voorraad**
(model × kleur × maat × klant, inkoop/verkoop, bijboeken), **Kassa** (bon, betaalwijze,
voorraad gaat automatisch omlaag), **Verkopen** (geschiedenis, annuleren zet voorraad terug).

## Lokaal draaien
```bash
cd dashboard
npm install
npm run build
npm run db:local                                   # tabellen aanmaken
node worker/seed-demo.mjs > /tmp/demo.sql && npx wrangler d1 execute gts-voorraad --local --file=/tmp/demo.sql   # optioneel: verzonnen testdata
npm run worker:dev                                 # http://localhost:8787
```
Lokale toegangscode staat in `.dev.vars` (niet in git). Tijdens ontwikkelen kan `npm run dev` (Vite) naast `worker:dev` draaien.

## Live zetten (Cloudflare)
```bash
npx wrangler login
npx wrangler d1 create gts-voorraad            # zet het database_id in wrangler.jsonc
npm run db:remote                              # tabellen aanmaken (zonder demo-data!)
npx wrangler secret put ACCESS_CODE            # de toegangscode voor het team
npx wrangler secret put SESSION_SECRET         # lange willekeurige tekst
npm run deploy
```
Koppel daarna eventueel een eigen adres, bijvoorbeeld `team.jouwdomein.sr`, in het Cloudflare-dashboard.
