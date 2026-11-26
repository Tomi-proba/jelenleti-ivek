# Élő Jelenléti Ív

Önálló webalkalmazás (nem Claude Artifact) automatikus, időzített jelenlét-ellenőrzéshez
Teams-webináriumokhoz, előadásokhoz. Bárki megnyithatja a linket, akinek elküldöd — nincs
szükség Claude-fiókra, csak egy munkahelyi Microsoft-fiókos bejelentkezésre (ugyanaz a fiók,
amivel a Teamsbe is belépnek).

## Hogyan működik

1. A résztvevők a linket megnyitva bejelentkeznek a Microsoft-fiókjukkal, és nyitva tartják a
   fület a webinárium alatt (pl. egy második böngészőablakban, a Teams-hívás mellett).
2. Az admin (a `ADMIN_EMAILS`-ben felsorolt e-mail címek) beállítja a címet, az időközt (pl. 20
   perc) és a körök számát, majd elindítja a munkamenetet.
3. Minden résztvevőnél a megadott időközönként felugrik egy ablak: "Itt vagyok ✓" — ezt nem lehet
   kattintás nélkül bezárni.
4. Az admin élőben látja, ki jelentkezett melyik körben, és bármikor Excelbe exportálhatja.

## Azure AD app regisztráció (egyszeri beállítás)

A bejelentkezéshez a saját cégetek Microsoft 365 / Azure tenantjában kell egy "App
registration"-t létrehozni. Ehhez globális vagy alkalmazás-admin jogosultság kell Azure-ban.

1. Nyisd meg: https://portal.azure.com → **Microsoft Entra ID** → **App registrations** → **New
   registration**.
2. Név: pl. `Élő Jelenléti Ív`. "Supported account types": **Accounts in this organizational
   directory only** (egy tenant — a saját cégetek). "Redirect URI": típus **Web**, érték:
   `https://<a-domained-ahova-deployolod>/api/auth/callback/microsoft-entra-id` (élesben a
   végleges domain; helyi teszthez `http://localhost:3000/api/auth/callback/microsoft-entra-id`
   is hozzávehető egy második redirect URI-ként).
3. Regisztráció után az **Overview** lapon másold ki az **Application (client) ID**-t és a
   **Directory (tenant) ID**-t.
4. **Certificates & secrets** → **New client secret** → add neki egy nevet, válassz lejárati
   időt → másold ki azonnal a **Value** mezőt (ez csak egyszer látható).
5. Nincs szükség extra API-engedélyre (Graph, Teams stb.) — az alap `openid`, `profile`, `email`
   elég, ezt a bejelentkezés automatikusan kéri.

Ezekből áll össze a `.env` három Azure-mezője:

```
AUTH_MICROSOFT_ENTRA_ID_ID="<Application (client) ID>"
AUTH_MICROSOFT_ENTRA_ID_SECRET="<a client secret Value mezője>"
AUTH_MICROSOFT_ENTRA_ID_ISSUER="https://login.microsoftonline.com/<Directory (tenant) ID>/v2.0"
```

## Adatbázis

Bármilyen Postgres megfelel. Leggyorsabb kezdésnek:

- **Supabase** (ingyenes tier elég): https://supabase.com → New project → a connection string a
  Project Settings → Database alatt van.
- **Vercel Postgres** / **Neon**: ha Vercelre deployolsz, ezek egy kattintással hozzáadhatók a
  projekthez a Vercel dashboardon (Storage fül), és a `DATABASE_URL`-t automatikusan beállítják.

Séma létrehozása az adatbázisban (helyben vagy élesben, a `DATABASE_URL` beállítása után):

```bash
npx prisma migrate deploy
```

## Helyi futtatás

```bash
cp .env.example .env   # töltsd ki a valós értékekkel
npm install
npx prisma migrate deploy
npm run dev
```

## Deploy (Vercel-lel a legegyszerűbb)

1. Töltsd fel ezt a projektet egy új GitHub repóba (vagy használd a `vercel` CLI-t egyenesen a
   mappából, GitHub nélkül: `npx vercel`).
2. https://vercel.com → **Add New Project** → importáld a repót.
3. A Vercel dashboardon, **Settings → Environment Variables** alatt állítsd be mind a
   `.env.example`-ben felsorolt kulcsot (DATABASE_URL, AUTH_SECRET, a három Azure-kulcs,
   ADMIN_EMAILS).
4. Deploy után menj vissza az Azure App registration **Redirect URI** beállításához, és írd át a
   véglegesre: `https://<a-vercel-domained>/api/auth/callback/microsoft-entra-id`.
5. Futtasd le a séma migrációt az éles adatbázison is: `DATABASE_URL="<éles url>" npx prisma
   migrate deploy` (helyben, a repo mappájából).

Ezután a kapott `https://<domain>` linket küldheted ki a webinárium Teams-chatjébe vagy
meghívójába — ez a "működő dolog", amit bárki megnyithat, Claude-fiók nélkül.

## Ismert korlátok

- Csak azokat a résztvevőket jelzi, akiknek **nyitva van a lap** — ha valaki becsukja vagy
  háttérbe teszi a böngészőt, nem kap push-értesítést, csak akkor jelentkezik be, amikor
  visszanéz a fülre.
- A jelenlét-ellenőrzés a szerveren mért időhöz van igazítva, nem a Teams-hívás tényleges
  résztvevő-listájához — ez egy önálló, a Teamstől független "ki volt a lapon" nyilvántartás.
