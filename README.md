# StrideLab - adatvezérelt futócipő webáruház

A StrideLab egy fiktív, reszponzív futócipő-webáruház. A projekt valószerű vásárlói problémát kezel: a felhasználó kereshet, szűrhet, rendezhet, részleteket tekinthet meg, kosárba helyezhet termékeket és ajánlatot kérhet.

## Technológiák

- HTML5, CSS3, JavaScript frontend
- Node.js saját REST backend
- SQLite perzisztens adatbázis (`data/stridelab.sqlite`, beépített `node:sqlite` modullal)
- `db.json` egyszeri indulóadat-importhoz és frontend tartalékadatként
- C# konzolos kliens
- C# WPF grafikus desktop kliens
- Node.js beépített tesztfuttató
- SQLite-alapú felhasználókezelés, scrypt jelszóhash és lejáró HttpOnly session

## Indítás

A projekt mappájában, Node.js 22.13 vagy újabb verzióval:

```bash
npm start
```

Ez elindítja a saját REST szervert a `http://localhost:3000` címen. A webes kliens ugyanerről a címről érhető el: `http://localhost:3000`.
Az első indításkor a szerver létrehozza a `data/stridelab.sqlite` adatbázist, és egyszer importálja bele a `db.json` termékeit. A további módosításokat már az SQLite adatbázis tárolja.

A korábbi Live Serveres indítás is működik, de ilyenkor a frontend a fallback adatokat használhatja, ha az `/api/shoes` végpont nem ugyanazon a hoston érhető el.

## REST API

| Metódus | Végpont | Funkció |
|---|---|---|
| GET | `/api/shoes` | Terméklista lekérése |
| GET | `/api/shoes/:id` | Egy termék lekérése |
| POST | `/api/shoes` | Új termék létrehozása |
| PUT | `/api/shoes/:id` | Termék módosítása |
| DELETE | `/api/shoes/:id` | Termék törlése |

A POST és PUT kéréseknél a `name`, `brand`, `category` és pozitív, egész forintban megadott `price` kötelező. Az `oldPrice` csak az aktuális árnál magasabb egész szám lehet. A szerver JSON választ, HTTP státuszkódot és hibaleírást ad.

## Fiókok és szerepkörök

- `/register` és `/login` - felhasználói regisztráció és belépés
- `/admin/login` - külön admin belépési útvonal
- `/account` - bejelentkezett felhasználói fiók
- `/admin` - adminisztrátori termékkatalógus-kezelő

Az új regisztráció mindig `user` szerepet kap. Terméket létrehozni, módosítani vagy törölni csak `admin` szerepkörű sessionnel lehet. Az adminfiókot első indítás előtt PowerShellből lehet létrehozni; nincs beépített alapjelszó:

```powershell
$env:STRIDELAB_ADMIN_EMAIL = "admin@stridelab.local"
$env:STRIDELAB_ADMIN_PASSWORD = "Saját, legalább 12 karakteres jelszó"
$env:STRIDELAB_ADMIN_DISPLAY_NAME = "StrideLab admin"
npm start
```

Ha ez az e-mail-cím még nem létezik, a szerver adminfiókot hoz létre. A jelszavak scrypt hashként tárolódnak, a HttpOnly session 12 óra után lejár. A környezeti változókat minden új szerverindítás előtt be kell állítani.

## Webes funkciók

- keresés modell, márka vagy kategória szerint
- márka szerinti szűrés
- ár és név szerinti rendezés
- akciós termékek szűrése
- részletes termékmodal
- localStorage-alapú kosár
- minden oldalon elérhető, fekete éjszakai mód kapcsoló, mentett beállítással
- név- és e-mail-validáció rendelés előtt
- inline ajánlatkérő és rendelési visszajelzés, felugró ablak nélkül
- reszponzív desktop és mobil elrendezés

## Desktop kliensek

Fordítás:

```bash
dotnet build desktop/StrideLab.Console/StrideLab.Console.csproj
dotnet build desktop/StrideLab.Desktop/StrideLab.Desktop.csproj
```

Futtatás:

```bash
dotnet run --project desktop/StrideLab.Console/StrideLab.Console.csproj
dotnet run --project desktop/StrideLab.Desktop/StrideLab.Desktop.csproj
```

A desktop kliensek a REST API-ról olvassák be a termékeket, ezért előbb az `npm start` parancsot kell futtatni.
A WPF kliens modern, professzionális üzleti vezérlőpultot használ: oldalsó navigációval, kereshető és márka szerint szűrt terméklistával, rendezési lehetőségekkel, részletes termékpanellel, KPI-kártyákkal és egységes, reszponzív stílussal.

## Tesztelés

```bash
npm test
```

Az automatikus tesztek a GET, POST, PUT, DELETE és hibás adatkezelési eseteket ellenőrzik. A teszteredmények és a teljes projektbemutató az egységes [szakvizsga dokumentumban](docs/StrideLab_vizsgadokumentum.docx) találhatók.

## Desktop telepítőkészlet készítése

Windows alatt PowerShellből futtatható:

```powershell
.\installer\build-release.ps1
```

A szkript önállóan futtatható publish mappákat készít a konzolos és a WinForms klienshez. Ha az Inno Setup telepítve van, a szkript az `installer/StrideLab.iss` fájlból telepítőt is fordít. A részletes előfeltételek az [installer/README.md](installer/README.md) fájlban találhatók.

## Dokumentáció és beadási csomag

- [docs/StrideLab_projektbemutatas.docx](docs/StrideLab_projektbemutatas.docx) - projektbemutató a célokról, funkciókról, technológiákról és a futó webalkalmazás képernyőképeiről; a Clean Architecture rétegeinek StrideLabra vetítésével és egy új funkció rétegenkénti fejlesztési példájával
- [docs/stridelab-web-fooldal.png](docs/stridelab-web-fooldal.png) - képernyőkép a weboldal főoldaláról
- [docs/stridelab-web-katalogus.png](docs/stridelab-web-katalogus.png) - képernyőkép a termékkatalógusról és a szűrőkről
- [docs/stridelab-web-bejelentkezes.png](docs/stridelab-web-bejelentkezes.png) - képernyőkép a bejelentkezési oldalról
- [docs/StrideLab_vizsgadokumentum.docx](docs/StrideLab_vizsgadokumentum.docx) - egységes, 78 oldalas vizsgadokumentum
- `data/stridelab.sqlite` - a futás közben használt SQLite adatbázis
- `db.json` - indulóadat-forrás és frontend tartalékadat
- `database.js` - SQLite séma, egyszeri seed-import és adatkezelő műveletek
- `server.js` - REST szerver és adatkezelés
- `index.html`, `style.css`, `app.js` - webes kliens
- `desktop/` - C# konzolos és grafikus kliens

## Csapatmunka dokumentálása

A projekt fejlesztői és feladataik:

| Csapattag | Szerep | Feladat |
|---|---|---|
| Fábián Tamás | Adatbázis- és adatmodell-fejlesztő, manuális tesztelő | SQLite adatbázis, `db.json` indulóadat-import, az adatmodell megtervezése, az adatok előkészítése és a manuális tesztek elvégzése |
| Kovács Martin | Backend, mobilalkalmazás- és automatizált tesztfejlesztő | REST API, szerveroldali adatkezelés, validáció, mobilalkalmazás, automatizált API-tesztek és tesztdokumentáció |
| Rutai Annamária | Frontend- és desktopfejlesztő | Reszponzív webes frontend, C# konzolos és WinForms asztali kliens |

Fábián Tamás az adatbázis és az adatmodell kialakításáért, valamint a manuális tesztek elvégzéséért felelt. Kovács Martin a REST backend elkészítését, a mobilalkalmazást, a validációt és az automatizált API-tesztek megírását végezte. Rutai Annamária készítette a webes frontend felületet, valamint a konzolos és grafikus asztali klienseket.
