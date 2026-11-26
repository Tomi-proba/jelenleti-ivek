# Élő Jelenléti Ív

Önálló webalkalmazás (nem Claude Artifact) automatikus, időzített jelenlét-ellenőrzéshez
Teams-webináriumokhoz, előadásokhoz. Bárki megnyithatja a linket, akinek elküldöd — nincs
bejelentkezés, nincs fiók, csak a saját neve beírása. Ez szándékos: a cél, hogy mindenki, aki a
hívásban van (cégen belülről vagy kívülről), azonnal, akadály nélkül bekerüljön.

## Hogyan működik

1. A résztvevők megnyitják a linket, beírják a nevüket, és nyitva tartják a fület a webinárium
   alatt (pl. egy második böngészőablakban, a Teams-hívás mellett).
2. Az admin (az `/admin` útvonalon, az `ADMIN_PASSWORD` jelszóval) beállítja a címet, az időközt
   (pl. 20 perc) és a körök számát, majd elindítja a munkamenetet.
3. Minden résztvevőnél a megadott időközönként felugrik egy ablak: "Itt vagyok ✓" — ezt nem lehet
   kattintás nélkül bezárni.
4. Az admin élőben látja, ki jelentkezett melyik körben, és bármikor Excelbe exportálhatja.

Az azonosítás szándékosan egyszerű (név beírása, nincs jelszó) — pont úgy, mint a régi
Microsoft Forms-linknél: bárki be tud írni bármilyen nevet, de ez nem jelenléti-ellenőrzés
céljára elfogadható kompromisszum a teljes akadálymentesség fejében.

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

## Deploy (Vercel-lel a legegyszerűbb, kb. 5 perc)

1. https://vercel.com → jelentkezz be (GitHub- vagy e-mail-fiókkal) → **Add New Project**.
2. A legegyszerűbb mód: a Vercel importálhatja ezt a mappát közvetlenül is a `vercel` CLI-vel
   (`npx vercel` a projekt mappájából, bejelentkezés után), vagy töltsd fel előbb egy saját
   GitHub repóba, és importáld onnan.
3. A Vercel dashboardon, **Settings → Environment Variables** alatt állítsd be:
   - `DATABASE_URL` (a Postgres kapcsolati stringed)
   - `ADMIN_PASSWORD` (egy általad választott jelszó — ezzel lépsz be az `/admin` oldalra)
4. Futtasd le a séma migrációt az éles adatbázison is: `DATABASE_URL="<éles url>" npx prisma
   migrate deploy` (helyben, a repo mappájából).

Ezután a kapott `https://<domain>` linket küldheted ki a webinárium Teams-chatjébe vagy
meghívójába — erre kattintva bárki, bejelentkezés nélkül bekerül. Az `/admin` alatt, a beállított
jelszóval éred el a vezérlőpultot.

## Ismert korlátok

- Csak azokat a résztvevőket jelzi, akiknek **nyitva van a lap** — ha valaki becsukja vagy
  háttérbe teszi a böngészőt, nem kap push-értesítést, csak akkor jelentkezik be, amikor
  visszanéz a fülre.
- A jelenlét-ellenőrzés a szerveren mért időhöz van igazítva, nem a Teams-hívás tényleges
  résztvevő-listájához — ez egy önálló, a Teamstől független "ki volt a lapon" nyilvántartás.
- Mivel nincs bejelentkezés, a nevek nincsenek hitelesítve — bárki beírhat bármilyen nevet
  (ugyanaz a korlát, mint a régi Forms-linknél volt).
