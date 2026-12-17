# Náš 2027 🎄

Vánoční hra pro Honzu a Páju: jak dobře se znáte a co spolu podniknete v roce 2027.

- **Frontend:** `index.html` (jeden soubor, hostovaný na GitHub Pages)
- **Backend:** `apps-script.gs` (Google Apps Script nad Google Sheetem)
- **Stránka:** https://jenda-30.github.io/nas-2027/

Kola:

1. **Já:** 30 otázek o sobě a 10 bonusových (každý zvlášť, klidně na mobilu)
2. **Ty:** tipuješ odpovědi toho druhého
3. **Odhalení:** spolu na jedné obrazovce otáčíte karty a sbíráte body
4. **Náš rok 2027:** společný plán, karta k vytištění a dopis do budoucna (otevře se 24. 12. 2027)

---

## 1. Google Sheet a Apps Script

1. Na [sheets.google.com](https://sheets.google.com) vytvoř **nový prázdný Sheet** (např. „Náš 2027 – data“).
2. V Sheetu otevři **Rozšíření → Apps Script**.
3. V editoru smaž obsah souboru `Kód.gs` (`Code.gs`) a vlož **celý obsah** souboru `apps-script.gs` z tohoto repozitáře.
4. Ulož (ikona diskety nebo `Ctrl+S`). Projekt si můžeš pojmenovat, třeba „Náš 2027“.

> List `data` i s hlavičkou (`hrac | typ | json | cas`) si skript vytvoří sám při prvním zápisu.

## 2. PINy (Vlastnosti skriptu)

PINy jsou **jen** tady. V kódu ani v repozitáři nikdy nejsou.

1. V editoru Apps Scriptu klikni vlevo na **⚙️ Nastavení projektu**.
2. Sjeď dolů na **Vlastnosti skriptu** a klikni na **Přidat vlastnost**.
3. Přidej dvě vlastnosti:

   | Vlastnost   | Hodnota                  |
   |-------------|--------------------------|
   | `PIN_HONZA` | Honzův 4místný PIN        |
   | `PIN_PAJA`  | Pájin 4místný PIN        |

4. Klikni na **Uložit vlastnosti skriptu**.

Každý si svůj PIN může zadat sám, aby ho ten druhý neznal. Po 5 špatných pokusech se přihlášení daného hráče na 15 minut zablokuje.

## 3. Nasazení jako webová aplikace

1. Vpravo nahoře klikni na **Nasadit → Nové nasazení**.
2. U „Vyberte typ“ klikni na ⚙️ a zvol **Webová aplikace**.
3. Nastav:
   - **Popis:** třeba `v1`
   - **Spustit jako:** **Já** (tvůj účet)
   - **Kdo má přístup:** **Kdokoli**
4. Klikni na **Nasadit**. Google si poprvé vyžádá **autorizaci**: vyber svůj účet → *Rozšířené* → *Přejít na Náš 2027 (nebezpečné)* → *Povolit*. Je to tvůj vlastní skript, proto to Google takhle varuje.
5. Zkopíruj **URL webové aplikace**. Končí na `/exec` a vypadá takto:
   `https://script.google.com/macros/s/AKfy…/exec`
6. URL vlož do `index.html` do `CONFIG.APPS_SCRIPT_URL` (úplně nahoře v souboru), commitni a pushni.

Kontrola: když URL otevřeš v prohlížeči, uvidíš `{"ok":true,"info":"Náš 2027 API běží. Používej POST."}`.

## 4. Nová verze skriptu po změně

Úprava kódu v editoru se **sama neprojeví**. Je potřeba nasadit novou verzi:

1. **Nasadit → Spravovat nasazení**.
2. U existujícího nasazení klikni na ✏️ (**Upravit**).
3. U **Verze** vyber **Nová verze**.
4. Klikni na **Nasadit**.

URL zůstane stejná, `index.html` tedy není potřeba měnit. (Kdybys místo toho udělal *Nové nasazení*, vznikne nová URL.)

Změna PINů ve Vlastnostech skriptu platí hned, bez nového nasazení.

## 5. Reset dat po testu

1. Otevři Sheet, list **data**.
2. Smaž všechny řádky **pod hlavičkou** (označ řádky 2 až konec → pravé tlačítko → *Smazat řádky*). Případně smaž celý list `data`, skript si ho vytvoří znovu.
3. V prohlížeči (na každém zařízení, kde se testovalo) smaž rozpracované odpovědi: klikni na **Odhlásit**, pak v nástrojích pro vývojáře (*F12 → Application → Local Storage*) smaž klíče začínající `nas2027_`. Případně otevři stránku v anonymním okně.

Zablokované přihlášení po špatných PINech vyprší samo do 15 minut.

---

## Jak hra funguje

- Přihlášení: výběr hráče a 4místný PIN. Každý požadavek posílá hráče a PIN a Apps Script je ověří proti Vlastnostem skriptu.
- Kola 1 a 2 se průběžně ukládají do zařízení (localStorage) a na server se odešlou až po dokončení kola. Lze je hrát v libovolném pořadí.
- Odpovědi toho druhého server vydá (`getReveal`) **až když oba dokončí kolo 1 i kolo 2**. Potom už odpovědi nejdou změnit.
- Kolo 3 a 4 se hrají spolu na jednom zařízení a stačí přihlášení jednoho z vás. Hodnocení i plán jsou společné.
- Dopis do budoucna: každý píše svůj. Když dopis píše ten, kdo není přihlášený, potvrdí ho svým PINem. Server dopisy vydá až od 24. 12. 2027.

### Bodování

| Typ | Bod |
|-----|-----|
| Výběr z možností | shoda = 1 |
| Škála 1–10 | rozdíl max ±1 = 1 |
| Pořadí (ot. 28) | shoda na 1. místě = 1 |
| Text | ten, o kom otázka je, klikne Trefa 1 / Skoro 0,5 / Vedle 0 |
| Bonus pořadí (B1–B8) | shoda na 1. místě = 1, shoda na 5. místě = 0,5 |
| Bonus volné pořadí (B9, B10) | každá trefa 0,2 (max 1) + sedící 1. místo 0,5 |

Body dostává vždy ten, kdo tipoval.
