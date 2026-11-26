# Élő Jelenléti Ív

Önálló webalkalmazás (nem Claude Artifact) automatikus, időzített jelenlét-ellenőrzéshez
Teams-webináriumokhoz, előadásokhoz. A résztvevők Microsoft-fiókkal (céges/iskolai **vagy**
személyes fiókkal is) jelentkeznek be, utána a megadott időközönként felugrik egy "Itt vagyok ✓"
értesítés — akkor is, ha épp a Teamsben vagy másik ablakban vannak.

## Hogyan működik

1. A résztvevők megnyitják a linket, bejelentkeznek a Microsoft-fiókjukkal, és engedélyezik az
   értesítéseket (egyszeri, böngésző által felkínált kérdés).
2. Az admin (a `ADMIN_EMAILS`-ben felsorolt e-mail címmel bejelentkezve) beállítja a címet, az
   időközt (pl. 20 perc) és a körök számát, majd elindítja a munkamenetet.
3. A megadott időközönként minden bejelentkezett résztvevőnél felugrik egy értesítés "Itt vagyok
   ✓" gombbal — ezt a Teams vagy bármilyen más app felett is meg lehet kattintani, nem kell
   visszaváltani erre a fülre. Emellett magán az oldalon is megjelenik ugyanez felugró ablakként,
   ha épp az van előtérben.
4. Az admin élőben látja, ki jelentkezett melyik körben, és bármikor Excelbe exportálhatja (név,
   e-mail, belépés időpontja, körönkénti jelzés, becsült jelenléti idő).

## Azure AD app regisztráció (egyszeri beállítás)

1. Nyisd meg: https://portal.azure.com → **Microsoft Entra ID** → **App registrations** → **New
   registration**.
2. Név: pl. `Élő Jelenléti Ív`. "Supported account types": válaszd a **"Accounts in any
   organizational directory and personal Microsoft accounts"** opciót — ez engedi be a céges,
   iskolai ÉS a személyes Microsoft-fiókokat is, hogy a cégen kívüli résztvevők is be tudjanak
   lépni. "Redirect URI": típus **Web**, érték:
   `https://<a-domained-ahova-deployolod>/api/auth/callback/microsoft-entra-id` (helyi teszthez
   `http://localhost:3000/api/auth/callback/microsoft-entra-id` is hozzávehető egy második
   redirect URI-ként).
3. Regisztráció után az **Overview** lapon másold ki az **Application (client) ID**-t.
4. **Certificates & secrets** → **New client secret** → add neki egy nevet, válassz lejárati
   időt → másold ki azonnal a **Value** mezőt (ez csak egyszer látható).
5. Nincs szükség extra API-engedélyre (Graph, Teams stb.) — az alap `openid`, `profile`, `email`
   elég, ezt a bejelentkezés automatikusan kéri.

Ezekből áll össze a `.env` két Azure-mezője:

```
AUTH_MICROSOFT_ENTRA_ID_ID="<Application (client) ID>"
AUTH_MICROSOFT_ENTRA_ID_SECRET="<a client secret Value mezője>"
```

(A tenant/issuer URL-t nem kell megadni — az app mindig a közös `common` végpontot használja, ami
mindenféle Microsoft-fiókot elfogad.)

## Böngésző-push értesítések (VAPID kulcsok)

Ehhez nem kell külső fiók, csak egy kulcspárt kell generálni:

```bash
npx web-push generate-vapid-keys
```

A kimenet két kulcsot ad — ezek kerülnek a `.env`-be:

```
NEXT_PUBLIC_VAPID_PUBLIC_KEY="<Public Key>"
VAPID_PRIVATE_KEY="<Private Key>"
VAPID_SUBJECT="mailto:sajat-email@cegedneve.hu"
```

## Adatbázis

Bármilyen Postgres megfelel. Leggyorsabb kezdésnek:

- **Supabase** (ingyenes tier elég): https://supabase.com → New project → a connection string a
  Project Settings → Database alatt van (a "Connect" gomb → ORM → Prisma fülön mindkét kapcsolati
  stringet megkapod készen).
- **Vercel Postgres** / **Neon**: ha Vercelre deployolsz, ezek egy kattintással hozzáadhatók a
  projekthez a Vercel dashboardon (Storage fül), és a `DATABASE_URL`-t automatikusan beállítják.

Séma létrehozása az adatbázisban (helyben vagy élesben, a `DATABASE_URL`/`DIRECT_URL` beállítása
után):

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

## Deploy (Vercel-lel a legegyszerűbb, kb. 5 perc)

1. https://vercel.com → jelentkezz be → **Add New Project** → importáld a GitHub repót.
2. A Vercel dashboardon, **Settings → Environment Variables** alatt állítsd be a
   `.env.example`-ben felsorolt összes kulcsot (`DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, a két
   Azure-kulcs, `ADMIN_EMAILS`, a három VAPID-kulcs).
3. Deploy után menj vissza az Azure App registration **Redirect URI** beállításához, és írd át a
   véglegesre: `https://<a-vercel-domained>/api/auth/callback/microsoft-entra-id`.
4. Futtasd le a séma migrációt az éles adatbázison is: `DATABASE_URL="<éles url>"
   DIRECT_URL="<éles direct url>" npx prisma migrate deploy` (helyben, a repo mappájából).

Ezután a kapott `https://<domain>` linket küldheted ki a webinárium Teams-chatjébe vagy
meghívójába. Az `/admin` alatt, a saját Microsoft-fiókoddal (ha szerepel az `ADMIN_EMAILS`-ben)
éred el a vezérlőpultot.

## Ismert korlátok

- A háttérbeli felugró értesítéshez a résztvevőnek egyszer engedélyeznie kell az értesítéseket a
  böngészőben — ha ezt elutasítja, csak akkor kap jelzést, ha ez a lap van előtérben (ugyanúgy
  működik, mint korábban).
- A jelenlét-ellenőrzés a szerveren mért időhöz van igazítva, nem a Teams-hívás tényleges
  résztvevő-listájához — ez egy önálló, a Teamstől független nyilvántartás.
- Az admin vezérlőpultnak **nyitva kell lennie** a munkamenet alatt: a rendszer ingyenes Vercel-
  csomagon nem futtat önálló háttérfolyamatot, ezért az új kör felismerése és az értesítések
  kiküldése az admin oldal rendszeres frissítéséhez van kötve (ami amúgy is történik, amíg az
  admin nyitva tartja a vezérlőpultot).
