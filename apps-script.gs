/**
 * Náš 2027 – backend (Google Apps Script nad Google Sheetem)
 *
 * PINy NEJSOU v kódu. Nastav je v: Nastavení projektu → Vlastnosti skriptu
 *   PIN_HONZA = ....
 *   PIN_PAJA  = ....
 *
 * Nasazení: Nasadit → Nové nasazení → Webová aplikace
 *   Spustit jako: Já · Kdo má přístup: Kdokoli
 */

var SHEET_NAME = 'data';
var HEADERS = ['hrac', 'typ', 'json', 'cas'];
var PLAYERS = ['honza', 'paja'];
var SHARED = 'spolecne';               // hodnocení a plán jsou společné pro oba
var MAX_FAILS = 5;                     // špatných pokusů…
var LOCK_SECONDS = 15 * 60;            // …a pak zámek na 15 minut
var LETTERS_OPEN_AT = new Date('2027-12-24T00:00:00+01:00');
var MAX_JSON = 45000;                  // limit buňky v Sheets je 50 000 znaků

/* ---------- vstupní body ---------- */

function doGet() {
  return out_({ ok: true, info: 'Náš 2027 API běží. Používej POST.' });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return out_({ ok: false, error: 'Neplatný požadavek.' });
  }
  try {
    return out_(handle_(req));
  } catch (err) {
    return out_({ ok: false, error: 'Chyba serveru: ' + (err && err.message ? err.message : err) });
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- router ---------- */

function handle_(req) {
  var action = String(req.action || '');
  var hrac = String(req.hrac || '').toLowerCase();

  var auth = checkPin_(hrac, req.pin);
  if (!auth.ok) return auth;

  switch (action) {
    case 'login':
      return { ok: true, hrac: hrac };

    case 'status':
      return statusResponse_();

    case 'submit': {
      var typ = String(req.typ || '');
      if (typ !== 'kolo1' && typ !== 'kolo2') return err_('Neznámé kolo.');
      if (!req.data || typeof req.data !== 'object') return err_('Chybí odpovědi.');
      if (revealReady_(readAll_())) return err_('Obě kola už máte oba hotová – odpovědi se už nedají měnit.');
      write_(hrac, typ, req.data);
      return statusResponse_();
    }

    case 'getReveal': {
      var rows = readAll_();
      if (!revealReady_(rows)) return { ok: true, ready: false, status: buildStatus_(rows) };
      return {
        ok: true,
        ready: true,
        kolo1: { honza: get_(rows, 'honza', 'kolo1'), paja: get_(rows, 'paja', 'kolo1') },
        kolo2: { honza: get_(rows, 'honza', 'kolo2'), paja: get_(rows, 'paja', 'kolo2') }
      };
    }

    case 'saveScores': {
      if (!revealReady_(readAll_())) return err_('Odhalení ještě není odemčené.');
      if (!req.data || typeof req.data !== 'object') return err_('Chybí hodnocení.');
      write_(SHARED, 'hodnoceni', req.data);
      return { ok: true };
    }

    case 'getScores': {
      var r1 = readAll_();
      if (!revealReady_(r1)) return err_('Odhalení ještě není odemčené.');
      return { ok: true, data: get_(r1, SHARED, 'hodnoceni') };
    }

    case 'savePlan': {
      if (!revealReady_(readAll_())) return err_('Plánování ještě není odemčené.');
      if (!req.data || typeof req.data !== 'object') return err_('Chybí plán.');
      write_(SHARED, 'plan', req.data);
      return { ok: true };
    }

    case 'getPlan': {
      var r2 = readAll_();
      if (!revealReady_(r2)) return err_('Plánování ještě není odemčené.');
      return { ok: true, data: get_(r2, SHARED, 'plan') };
    }

    case 'saveLetter': {
      // Dopis píše „autor“. Pokud to není přihlášený hráč, musí autor zadat svůj PIN.
      var autor = String(req.autor || hrac).toLowerCase();
      if (PLAYERS.indexOf(autor) < 0) return err_('Neznámý autor.');
      if (autor !== hrac) {
        var a2 = checkPin_(autor, req.autorPin);
        if (!a2.ok) return { ok: false, autorAuth: false, error: a2.error };
      }
      var text = String(req.text || '').trim();
      if (!text) return err_('Dopis je prázdný.');
      if (text.length > 5000) return err_('Dopis je moc dlouhý (max 5000 znaků).');
      write_(autor, 'dopis', { text: text });
      return { ok: true, dopisy: lettersWritten_(readAll_()) };
    }

    case 'getLetters': {
      var r3 = readAll_();
      var now = new Date();
      if (now.getTime() < LETTERS_OPEN_AT.getTime()) {
        return { ok: true, open: false, openAt: LETTERS_OPEN_AT.toISOString(), dopisy: lettersWritten_(r3) };
      }
      var l1 = get_(r3, 'honza', 'dopis'), l2 = get_(r3, 'paja', 'dopis');
      return { ok: true, open: true, letters: { honza: l1 ? l1.text : null, paja: l2 ? l2.text : null } };
    }

    default:
      return err_('Neznámá akce.');
  }
}

function err_(msg) { return { ok: false, error: msg }; }

/* ---------- PIN + zámek ---------- */

function checkPin_(hrac, pin) {
  if (PLAYERS.indexOf(hrac) < 0) return err_('Neznámý hráč.');
  var cache = CacheService.getScriptCache();
  var lockKey = 'lock_' + hrac, failKey = 'fail_' + hrac;

  var lockedUntil = Number(cache.get(lockKey) || 0);
  if (lockedUntil && Date.now() < lockedUntil) {
    var min = Math.ceil((lockedUntil - Date.now()) / 60000);
    return { ok: false, locked: true, error: 'Příliš mnoho špatných pokusů. Zkus to znovu za ' + min + ' min.' };
  }

  var expected = PropertiesService.getScriptProperties().getProperty('PIN_' + hrac.toUpperCase());
  if (!expected) return err_('PIN pro tohoto hráče není na serveru nastavený (Vlastnosti skriptu).');

  if (String(pin || '') !== String(expected).trim()) {
    var fails = Number(cache.get(failKey) || 0) + 1;
    if (fails >= MAX_FAILS) {
      cache.put(lockKey, String(Date.now() + LOCK_SECONDS * 1000), LOCK_SECONDS);
      cache.remove(failKey);
      return { ok: false, locked: true, auth: false, error: 'Špatný PIN. Přihlášení je na 15 minut zablokované.' };
    }
    cache.put(failKey, String(fails), LOCK_SECONDS);
    return { ok: false, auth: false, error: 'Špatný PIN. Zbývá pokusů: ' + (MAX_FAILS - fails) + '.' };
  }
  cache.remove(failKey);
  return { ok: true };
}

/* ---------- Sheet ---------- */

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  var first = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (first.join('|') !== HEADERS.join('|')) {
    if (sh.getLastRow() === 0 || first.join('') === '') {
      sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
      sh.setFrozenRows(1);
    } else {
      sh.insertRowBefore(1);
      sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function readAll_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, HEADERS.length).getValues().map(function (r, i) {
    return { row: i + 2, hrac: String(r[0]), typ: String(r[1]), json: String(r[2]) };
  });
}

function find_(rows, hrac, typ) {
  for (var i = 0; i < rows.length; i++) if (rows[i].hrac === hrac && rows[i].typ === typ) return rows[i];
  return null;
}

function get_(rows, hrac, typ) {
  var r = find_(rows, hrac, typ);
  if (!r || !r.json) return null;
  try { return JSON.parse(r.json); } catch (e) { return null; }
}

function write_(hrac, typ, data) {
  var json = JSON.stringify(data);
  if (json.length > MAX_JSON) throw new Error('Data jsou příliš velká.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var existing = find_(readAll_(), hrac, typ);
    var values = [[hrac, typ, json, new Date()]];
    if (existing) sh.getRange(existing.row, 1, 1, HEADERS.length).setValues(values);
    else sh.appendRow(values[0]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

/* ---------- stav (bez obsahu) ---------- */

function revealReady_(rows) {
  return PLAYERS.every(function (p) { return find_(rows, p, 'kolo1') && find_(rows, p, 'kolo2'); });
}

function lettersWritten_(rows) {
  return { honza: !!find_(rows, 'honza', 'dopis'), paja: !!find_(rows, 'paja', 'dopis') };
}

function buildStatus_(rows) {
  var hraci = {};
  PLAYERS.forEach(function (p) {
    hraci[p] = { kolo1: !!find_(rows, p, 'kolo1'), kolo2: !!find_(rows, p, 'kolo2') };
  });
  var sc = get_(rows, SHARED, 'hodnoceni');
  return {
    hraci: hraci,
    odhaleni: revealReady_(rows),
    kolo3: { zahajeno: !!sc, hotovo: !!(sc && sc.done) },
    plan: !!find_(rows, SHARED, 'plan'),
    dopisy: lettersWritten_(rows)
  };
}

function statusResponse_() {
  return { ok: true, status: buildStatus_(readAll_()) };
}
