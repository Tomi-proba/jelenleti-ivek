# Élő Jelenléti Ív

Önálló webalkalmazás (nem Claude Artifact) automatikus, időzített jelenlét-ellenőrzéshez
Teams-webináriumokhoz, előadásokhoz. A résztvevők bejelentkezés nélkül, név+e-mail megadásával
használják; a megadott (vagy véletlenszerű) időközönként felugrik egy "Itt vagyok ✓" értesítés —
akkor is, ha épp a Teamsben vagy másik ablakban vannak. A hívás után a Teams saját, letölthető
jelenléti listáját is be lehet tölteni, hogy a valódi belépés/kilépés időpont is bekerüljön az
Excel exportba.

## Hogyan működik

1. A résztvevők megnyitják a linket, beírják a nevüket és e-mail címüket, és engedélyezik az
   értesítéseket (egyszeri, böngésző által felkínált kérdés).
2. Az admin (az `/admin` útvonalon, az `ADMIN_PASSWORD` jelszóval) beállítja a címet, a körök
   számát, és az időközt — **fix** (pl. mindig 20 perc) vagy **véletlenszerű** (pl. 10–30 perc
   közötti, kiszámíthatatlan) móddal —, majd elindítja a munkamenetet. A résztvevők **sosem
   látják**, milyen gyakran jön az ellenőrzés.
3. A kiszámolt időpontokban minden bejelentkezett résztvevőnél felugrik egy értesítés "Itt vagyok
   ✓" gombbal — ezt a Teams vagy bármilyen más app felett is meg lehet kattintani, nem kell
   visszaváltani erre a fülre. Emellett magán az oldalon is megjelenik ugyanez felugró ablakként.
4. Az admin élőben látja, ki jelentkezett melyik körben.
5. A hívás után: a Teams résztvevők paneljén (⋯ menü) van egy **"Jelenléti lista letöltése"**
   gomb — az onnan kapott CSV-t fel lehet tölteni az admin felületen, ez automatikusan
   összefésülődik a saját adatainkkal (ki melyik körben jelentkezett) egyetlen Excel exportba: név,
   e-mail, valódi Teams-belépés/kilépés időpontja, körönkénti jelzés, becsült aktív idő.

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
   `.env.example`-ben felsorolt összes kulcsot (`DATABASE_URL`, `DIRECT_URL`, `ADMIN_PASSWORD`, a
   három VAPID-kulcs).
3. Futtasd le a séma migrációt az éles adatbázison is: `DATABASE_URL="<éles url>"
   DIRECT_URL="<éles direct url>" npx prisma migrate deploy` (helyben, a repo mappájából).

Ezután a kapott `https://<domain>` linket küldheted ki a webinárium Teams-chatjébe vagy
meghívójába. Az `/admin` alatt, a beállított jelszóval éred el a vezérlőpultot.

## Ismert korlátok

- Az app önmagában **nem ellenőrzi ténylegesen**, hogy valaki bent van-e a Teams-hívásban — csak
  azt méri, ki kattintott a gombra, amikor kellett. Ezt egészíti ki (hívás utáni, kézi lépéssel) a
  Teams saját jelenléti listájának importálása.
- A háttérbeli felugró értesítéshez a résztvevőnek egyszer engedélyeznie kell az értesítéseket a
  böngészőben — ha ezt elutasítja, csak akkor kap jelzést, ha ez a lap van előtérben.
- Mivel nincs bejelentkezés, a nevek/e-mailek nincsenek hitelesítve a saját check-in adatoknál —
  ezt hidalja át a Teams-CSV import, ami a hívás tényleges résztvevőit is mutatja.
- Az admin vezérlőpultnak **nyitva kell lennie** a munkamenet alatt: a rendszer ingyenes Vercel-
  csomagon nem futtat önálló háttérfolyamatot, ezért az új kör felismerése és az értesítések
  kiküldése az admin oldal rendszeres frissítéséhez van kötve (ami amúgy is történik, amíg az
  admin nyitva tartja a vezérlőpultot).
- A Teams CSV-export formátuma Teams-verziónként/nyelvi beállítástól függően eltérhet — a beolvasó
  kulcsszavak alapján, rugalmasan keresi a oszlopokat; ha az első próbálkozásra nem sikerül, küldd
  el a fájl első pár sorát, és pontosítjuk a felismerést.
