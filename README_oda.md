# Ukens middager

En app for å planlegge ukens middager og handle det som mangler.

1. Velg middager til dagene i kommende uke, eller trykk «Overrask meg».
2. Ta bilder av kjøleskapet, fryseren og matskuffen.
3. Få handleliste med mengder, og oppskrifter til hver middag.
4. Se forslag til varer og priser, og legg dem i handlekurven hos Oda. Du betaler selv hos Oda.

## Hvor virker hva?

| | Åpnet i Claude | GitHub Pages |
|---|---|---|
| Velge middager, egne retter og egne bilder | Ja | Ja |
| Lese bilder av kjøleskap, fryser og matskuff | Ja | Nei, skriv inn varene selv |
| Mengder og oppskrifter | Ja | Nei, enkel ingrediensliste |
| Fylle handlekurven hos Oda | Ja | Nei, lenker til søk hos Oda |

Forskjellen er at bildelesing og innlogging hos Oda krever en sikker tjener. Når appen er åpnet i Claude, tar Claude seg av begge deler. GitHub Pages viser bare filer.

## Koble til Oda i Claude

Legg til en egendefinert kobling i innstillingene i Claude:

- Navn: `Oda` (må skrives akkurat slik)
- Adresse: `https://oda.com/mcp`

Du logger inn på Odas egen side. Appen ser aldri passordet.

## Endre rettene

Rettene står øverst i skriptet i `index.html`, i listen `DISHES`. Hver linje har en id, et navn og ingrediensene.

## Publisere på GitHub Pages

Last opp `index.html` og `README.md`. Gå til Settings → Pages, velg «Deploy from a branch», `main` og `/(root)`.

Appen fungerer med Oda, men er ikke laget av Oda.
