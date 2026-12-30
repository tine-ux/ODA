# Ukens middager

En app for å planlegge ukens middager og handle det som mangler. Den virker uten Claude.

1. Velg middager til dagene i kommende uke, eller trykk «Overrask meg».
2. Ta bilder av kjøleskapet, fryseren og matskuffen.
3. Få handleliste med mengder, og oppskrifter til hver middag.
4. Se forslag til varer og priser, og legg dem i handlekurven hos Oda. Du betaler selv hos Oda.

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
- Middager og handlelister lagres i nettleseren, og deles derfor ikke mellom mobil og PC.
- Feilsøking: åpne prosjektet hos Cloudflare og se under **Logs**.

## Endre rettene

Rettene står øverst i skriptet i `index.html`, i listen `DISHES`. Hver linje har en id, et navn og ingrediensene.

Appen fungerer med Oda, men er ikke laget av Oda.
