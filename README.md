# StrideLab - adatvezérelt futócipő webáruház

A StrideLab egy fiktív, reszponzív futócipő-webáruház. A projekt valószerű vásárlói problémát kezel: a felhasználó kereshet, szűrhet, rendezhet, részleteket tekinthet meg, kosárba helyezhet termékeket és ajánlatot kérhet.

## Technológiák

- Vue 3 frontend Vite-tal fordítva (`frontend/`)
- C# ASP.NET Core minimal REST backend (`desktop/StrideLab.Backend`)
- SQLite perzisztens adatbázis (`data/stridelab.sqlite`, `Microsoft.Data.Sqlite` csomaggal)
- `db.json` egyszeri indulóadat-importhoz az SQLite adatbázisba
- C# konzolos kliens
- C# WPF grafikus desktop kliens
- Node.js beépített tesztfuttató a C# API integrációs tesztjeihez
- SQLite-alapú felhasználókezelés, scrypt jelszóhash és lejáró HttpOnly session

## Indítás

A backend futtatásához .NET 10 SDK vagy futtatókörnyezet szükséges. A projekt gyökeréből indítható közvetlenül:

```bash
dotnet run --project desktop/StrideLab.Backend/StrideLab.Backend.csproj
```

Az `npm start` előbb lefordítja a Vue felületet, majd elindítja a C# backendet. Az ASP.NET Core API és a webes kliens alapértelmezésben a `http://localhost:3000` címen érhető el. A fejlesztői indítás a meglévő `data/stridelab.sqlite` adatbázist használja; üres adatbázis esetén egyszer importálja a `db.json` termékeit.

A Vue fejlesztői szerver külön is futtatható: `npm run dev:frontend` (http://localhost:5173). Az `/api` kéréseket automatikusan a localhost:3000 C# backendhez továbbítja. Kiadáshoz `npm run build:frontend` készíti el a `frontend/dist` állományait.

A `PORT` környezeti változóval módosítható a port, a `STRIDELAB_DB_PATH` változóval pedig az SQLite adatbázis elérési útja. Telepített környezetben az adatbázis alapértelmezett helye az `App_Data/data/stridelab.sqlite`, amely az alkalmazás írható adatkönyvtárában tartja az adatokat.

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
dotnet run --project desktop/StrideLab.Backend/StrideLab.Backend.csproj
```

Ha ez az e-mail-cím még nem létezik, a szerver adminfiókot hoz létre. A jelszavak scrypt hashként tárolódnak; a meglévő Node backend hash-eit az első sikeres bejelentkezés után a C# backend új formátumra cseréli. A HttpOnly session 12 óra után lejár. A környezeti változókat minden új szerverindítás előtt be kell állítani.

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

A desktop kliensek a REST API-ról olvassák be a termékeket, ezért előbb a C# backendet kell elindítani: `dotnet run --project desktop/StrideLab.Backend/StrideLab.Backend.csproj` vagy `npm start`.
A WPF kliens modern, professzionális üzleti vezérlőpultot használ: oldalsó navigációval, kereshető és márka szerint szűrt terméklistával, rendezési lehetőségekkel, részletes termékpanellel, KPI-kártyákkal és egységes, reszponzív stílussal.

## Tesztelés

```bash
npm test
```

Az automatikus tesztek lefordítják a Vue alkalmazást, elindítják a C# ASP.NET Core backendet ideiglenes SQLite-adatbázissal, majd a REST végpontokat és a Vue SPA kiszolgálását ellenőrzik. A futtatáshoz .NET 10 SDK és Node.js 22.13+ szükséges.

## Desktop telepítőkészlet készítése

Windows alatt PowerShellből futtatható:

```powershell
.\installer\build-release.ps1
```

A szkript lefordítja a Vue frontendet, publish mappát készít a C# REST backendhez, a konzolos klienshez és a WPF alkalmazáshoz, majd a Vue buildet a backend mellé csomagolja. Ha az Inno Setup telepítve van, telepítőt fordít, amely a C# backendet és az asztali klienst is elindítja. A részletes előfeltételek az [installer/README.md](installer/README.md) fájlban találhatók.

## Dokumentáció és beadási csomag

- [docs/StrideLab_vezetosegi_bemutato.pptx](docs/StrideLab_vezetosegi_bemutato.pptx) - vezetői projektbemutató a felhasználói folyamatról, architektúráról, készültségről és a pilot előtti döntési pontokról
- [docs/StrideLab_projektbemutatas.docx](docs/StrideLab_projektbemutatas.docx) - projektbemutató a célokról, funkciókról, technológiákról és a futó webalkalmazás képernyőképeiről; a Clean Architecture rétegeinek StrideLabra vetítésével és egy új funkció rétegenkénti fejlesztési példájával
- [docs/stridelab-web-fooldal.png](docs/stridelab-web-fooldal.png) - képernyőkép a weboldal főoldaláról
- [docs/stridelab-web-katalogus.png](docs/stridelab-web-katalogus.png) - képernyőkép a termékkatalógusról és a szűrőkről
- [docs/stridelab-web-bejelentkezes.png](docs/stridelab-web-bejelentkezes.png) - képernyőkép a bejelentkezési oldalról
- [docs/StrideLab_vizsgadokumentum.docx](docs/StrideLab_vizsgadokumentum.docx) - egységes, 78 oldalas vizsgadokumentum
- `data/stridelab.sqlite` - a futás közben használt SQLite adatbázis
- `db.json` - indulóadat-forrás és frontend tartalékadat
- `desktop/StrideLab.Backend/` - C# ASP.NET Core REST API és SQLite-adatkezelés
- `frontend/src/` - Vue 3 komponensek és Vite-konfiguráció
- `desktop/` - C# konzolos és grafikus kliens

## Csapatmunka dokumentálása

A projekt fejlesztői és feladataik:

| Csapattag | Szerep | Feladat |
|---|---|---|
| Fábián Tamás | Adatbázis- és adatmodell-fejlesztő, manuális tesztelő | SQLite adatbázis, `db.json` indulóadat-import, az adatmodell megtervezése, az adatok előkészítése és a manuális tesztek elvégzése |
| Kovács Martin | Backend, mobilalkalmazás- és automatizált tesztfejlesztő | REST API, szerveroldali adatkezelés, validáció, mobilalkalmazás, automatizált API-tesztek és tesztdokumentáció |
| Rutai Annamária | Frontend- és desktopfejlesztő | Reszponzív webes frontend, C# konzolos és WinForms asztali kliens |

Fábián Tamás az adatbázis és az adatmodell kialakításáért, valamint a manuális tesztek elvégzéséért felelt. Kovács Martin a REST backend elkészítését, a mobilalkalmazást, a validációt és az automatizált API-tesztek megírását végezte. Rutai Annamária készítette a webes frontend felületet, valamint a konzolos és grafikus asztali klienseket.
