# Ukens middager

En app for å planlegge ukens middager og handle det som mangler. Den virker uten Claude.

1. Trykk **Velg middager for meg**, så fylles uka med retter fra listen. Du kan også velge selv, eller trykk «Overrask meg» for en ny, veldig enkel rett. Mandag blir overraskelsen alltid pasta.
2. Ta bilder av kjøleskapet, fryseren og matskuffen. Bildene blir liggende til bestillingen er gjennomført.
3. Få handleliste dag for dag, og oppskrifter til hver middag. Det dere har hjemme er strøket over.
4. Se forslag til varer og priser, og legg dem i handlekurven hos Oda. Du betaler selv hos Oda.
5. Trykk **Bestillingen er gjennomført** når du har betalt. Da slettes bildene.
6. Gi varene tommel opp eller ned, i handlelisten eller på Oda-siden, gjerne med en kommentar. Appen bruker det neste gang den velger varer.

## Filene

- `index.html`: selve appen
- `worker.js`: tjeneren som tar seg av innloggingen hos Oda og leser bildene
- `wrangler.jsonc`: oppsett for Cloudflare

Alle tre må ligge øverst i repositoryet, ikke i en mappe.

## Få appen på nett

GitHub kan lagre koden, men ikke logge inn hos Oda. Derfor kjører appen hos Cloudflare, som henter koden herfra.

1. Lag en gratis konto på https://dash.cloudflare.com
2. Gå til **Workers & Pages** og velg **Create application**.
3. Velg **GitHub**, logg inn og velg dette repositoryet.
4. Skriv `ukens-middager` som navn på prosjektet. Det må være likt navnet i `wrangler.jsonc`.
5. Trykk **Save and Deploy**.
6. Åpne adressen du får, som slutter på `.workers.dev`, og trykk **Logg inn hos Oda**.

Når du endrer en fil her på GitHub, oppdateres appen av seg selv.

## Verdt å vite

- Passordet skriver du bare på Odas egen side. Appen får kun søke i varer og lese og endre handlekurven.
- Tilgangen lagres kryptert hos Cloudflare, og slettes når du logger ut eller etter 60 dager uten bruk.
- Bilder og oppskrifter lages av Cloudflares AI-tjeneste, som har en gratis dagskvote. Bare de som er logget inn hos Oda i appen, kan bruke den.
- Middager, handlelister, bilder og tilbakemeldinger lagres i nettleseren, og deles derfor ikke mellom mobil og PC. De forsvinner hvis du sletter nettleserdata.
- Appen kan ikke se når du har betalt hos Oda. Derfor må du trykke på knappen selv.
- Feilsøking: åpne prosjektet hos Cloudflare og se under **Logs**.

## Slik regnes det dere har hjemme

- Dagene går i rekkefølge, og det som brukes én dag er ikke igjen til neste. Én salat strykes derfor bare på én middag.
- Vet ikke appen hvor mye dere har, regner den med at det er nok til én middag.
- Salt, pepper, olje, smør, hvitløk, krydder og liknende holder til flere middager. Listen heter `LASTS` i `index.html`.

## Slik velger appen middager for deg

- Mandag er pasta, og fredag er taco. Hver tredje fredag er det noe annet. Tallet `TACOFRI` i `index.html` styrer hvilken uke det er.
- Appen husker ukene som er lagret i nettleseren, og velger retter det er lenge siden dere har hatt.
- Middager du har valgt selv blir stående. Trykk en gang til for å få andre forslag på resten.

## Endre rettene

Rettene står øverst i skriptet i `index.html`, i listen `DISHES`. Hver linje har en id, et navn og ingrediensene. Appen sorterer dem alfabetisk selv.

Når du er logget inn, finner AI-tjenesten på overraskelsene. Listen `BACKUP` har enkle reserveretter til når den ikke er tilgjengelig, eller foreslår noe som ikke passer.

Appen fungerer med Oda, men er ikke laget av Oda.
