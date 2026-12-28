// ===== Settings =====
const SECRET = 'PUT-YOUR-OWN-SECRET-CODE-HERE';   // change this
const STAFF = 'COUNTER-STAFF-CODE';           // code for counter staff, different from SECRET

// Run once to create all the sheets
function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('Asia/Dhaka');
  const sh = name => ss.getSheetByName(name) || ss.insertSheet(name);
  const head = ['Time', 'TrxID', 'Amount', 'Customer', 'Ref'];

  sh('All').getRange(1, 1, 1, 8).setValues([head.concat(['Category', 'Food?', 'Entry?'])]);
  ['Food', 'Entry'].forEach(n => {
    sh(n).getRange(1, 1, 1, 5).setValues([head]);
    sh(n).getRange('A2').setFormula('=IFERROR(FILTER(All!A2:E, All!F2:F="' + n + '"), "")');
    sh(n).getRange('A2:A').setNumberFormat('dd/mm/yyyy hh:mm');
  });
  sh('Summary').getRange('A1:C4').setValues([
    ['', 'Today total', 'All-time total'],
    ['Food',    '=SUMIFS(All!C:C,All!F:F,"Food",All!A:A,">="&TODAY())',    '=SUMIF(All!F:F,"Food",All!C:C)'],
    ['Entry',   '=SUMIFS(All!C:C,All!F:F,"Entry",All!A:A,">="&TODAY())',   '=SUMIF(All!F:F,"Entry",All!C:C)'],
    ['Pending', '=SUMIFS(All!C:C,All!F:F,"Pending",All!A:A,">="&TODAY())', '=SUMIF(All!F:F,"Pending",All!C:C)']
  ]);
}

// The Tampermonkey script sends payments here
function doPost(e) {
  const out = t => ContentService.createTextOutput(t);
  if (e.parameter.key !== SECRET) return out('denied');
  const rows = JSON.parse(e.postData.contents).rows || [];

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName('All');
    const last = sh.getLastRow();
    const seen = new Set(last > 1 ? sh.getRange(2, 2, last - 1, 1).getValues().map(r => String(r[0])) : []);
    let row = last;
    rows.slice().reverse().forEach(p => {       // oldest goes in first
      if (seen.has(p.trx)) return;
      seen.add(p.trx);
      row++;
      const time = Utilities.parseDate(p.time, 'Asia/Dhaka', 'dd/MM/yyyy hh:mm a');
      sh.getRange(row, 1, 1, 6).setValues([[time, p.trx, p.amount, "'" + p.from, '', 'Pending']]);
      sh.getRange(row, 1).setNumberFormat('dd/mm/yyyy hh:mm');
      sh.getRange(row, 7, 1, 2).insertCheckboxes();
      sh.getRange(row, 1, 1, 8).setBackground('#fff2cc');
    });
    PropertiesService.getScriptProperties().setProperty('lastSync', String(Date.now()));
  } finally {
    lock.releaseLock();
  }
  return out('ok');
}

// Tick boxes for fixing mistakes in the Sheet
function onEdit(e) {
  const r = e.range, sh = r.getSheet();
  if (sh.getName() !== 'All' || r.getRow() < 2 || r.getColumn() < 7 || r.getColumn() > 8) return;
  const row = r.getRow();
  let [food, entry] = sh.getRange(row, 7, 1, 2).getValues()[0];
  if (r.getValue() === true) setCategory(sh, row, r.getColumn() === 7 ? 'Food' : 'Entry');
  else setCategory(sh, row, food ? 'Food' : entry ? 'Entry' : 'Pending');
}

function setCategory(sh, row, cat) {
  sh.getRange(row, 6, 1, 3).setValues([[cat, cat === 'Food', cat === 'Entry']]);
  sh.getRange(row, 1, 1, 8).setBackground(cat === 'Pending' ? '#fff2cc' : null);
}

// ===== Button page =====
function doGet(e) {
  if (e.parameter.key !== STAFF) return ContentService.createTextOutput('denied');
  return HtmlService.createHtmlOutput(PAGE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getPending(key) {
  if (key !== STAFF) throw new Error('denied');
  const sh = SpreadsheetApp.getActive().getSheetByName('All');
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues()
    .filter(r => r[5] === 'Pending')
    .map(r => ({
      time: Utilities.formatDate(r[0], 'Asia/Dhaka', 'hh:mm a'),
      trx: r[1], amount: r[2], from: String(r[3])
    }));
}

// checks how long since data last came from the portal
function isStale(key) {
  if (key !== STAFF) throw new Error('denied');
  const t = Number(PropertiesService.getScriptProperties().getProperty('lastSync') || 0);
  return Date.now() - t > 2 * 60000;
}

function assign(key, trx, cat) {
  if (key !== STAFF || (cat !== 'Food' && cat !== 'Entry')) throw new Error('denied');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName('All');
    const rows = sh.getRange(1, 1, sh.getLastRow(), 6).getValues();
    const i = rows.findIndex(r => r[1] === trx);
    // if the other counter already took it, do not change it
    if (i < 1 || rows[i][5] !== 'Pending') return false;
    setCategory(sh, i + 1, cat);
    SpreadsheetApp.flush();
    return true;
  } finally {
    lock.releaseLock();
  }
}

// Today's total (starts from 0 at midnight)
function getSummary(key) {
  if (key !== STAFF) throw new Error('denied');
  const day = d => Utilities.formatDate(d, 'Asia/Dhaka', 'yyyy-MM-dd');
  const today = day(new Date());
  const total = { Food: 0, Entry: 0, Pending: 0 };
  const sh = SpreadsheetApp.getActive().getSheetByName('All');
  if (sh.getLastRow() < 2) return total;
  sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(r => {
    if (r[0] instanceof Date && day(r[0]) === today && r[5] in total) total[r[5]] += Number(r[2]);
  });
  return total;
}

const PAGE = `<!DOCTYPE html>
<style>
  body{font-family:sans-serif;margin:12px}
  .card{border:1px solid #ccc;border-radius:10px;padding:12px;margin-bottom:12px}
  .amt{font-size:28px;font-weight:bold}
  button{width:48%;padding:18px;font-size:20px;border:0;border-radius:8px;color:#fff;margin-right:2%}
  table{width:100%;max-width:520px;border-collapse:collapse;text-align:center;font-weight:bold;font-size:20px}
  th,td{border:2px solid #000;padding:10px;width:50%}
  .h{background:#ffff00}.g{background:#34a853}.r{background:#ff0000}
  .f{background:#e8710a}.n{background:#1a73e8}
</style>
<table id="sum">
  <tr class="h"><th>Counters</th><th>Today's Payment</th></tr>
  <tr class="g"><td>Food</td><td id="s-Food">-</td></tr>
  <tr class="g"><td>Entry</td><td id="s-Entry">-</td></tr>
  <tr class="r"><td>Pending</td><td id="s-Pending">-</td></tr>
</table>
<h3>Whose payment?</h3>
<p id="warn" style="color:#d93025;font-weight:bold"></p>
<p id="msg"></p>
<div id="list">Loading...</div>
<script>
  let key = '';
  const el = (tag, text, cls) => {
    const x = document.createElement(tag);
    x.textContent = text; if (cls) x.className = cls; return x;
  };
  const hidden = new Set();   // do not show a clicked payment again
  let loading = false;
  const say = t => document.getElementById('msg').textContent = t;

  function show(items) {
    const list = document.getElementById('list');
    list.textContent = '';
    items.filter(p => !hidden.has(p.trx)).reverse().forEach(p => {
      const card = el('div', '', 'card');
      card.append(el('div', 'Tk ' + p.amount, 'amt'),
        el('p', p.from + ' | ' + p.time + ' | ' + p.trx));
      [['Food', 'f'], ['Entry', 'n']].forEach(([cat, cls]) => {
        const b = el('button', cat, cls);
        b.onclick = () => save(card, p, cat);
        card.append(b);
      });
      list.append(card);
    });
    empty();
  }

  function empty() {
    const list = document.getElementById('list');
    if (!list.children.length) list.textContent = 'No pending payments';
  }

  // removes the card at once; saving happens in the background
  function save(card, p, cat) {
    hidden.add(p.trx);
    card.remove();
    empty();
    say('Tk ' + p.amount + ' -> ' + cat + ' (saving...)');
    google.script.run
      .withSuccessHandler(ok => {
        // so it comes back if unticked in the Sheet
        setTimeout(() => hidden.delete(p.trx), 10000);
        summary();
        say(ok ? 'Tk ' + p.amount + ' -> ' + cat + ' saved'
               : p.trx + ' was already taken');
      })
      .withFailureHandler(() => {
        hidden.delete(p.trx);
        say(p.trx + ' was not saved, press again');
        load();
      })
      .assign(key, p.trx, cat);
  }

  function summary() {
    google.script.run.withSuccessHandler(t => {
      Object.keys(t).forEach(k => document.getElementById('s-' + k).textContent = t[k]);
    }).getSummary(key);
  }

  function load() {
    summary();
    if (loading) return;
    loading = true;
    google.script.run
      .withSuccessHandler(items => { loading = false; show(items); })
      .withFailureHandler(() => { loading = false; })
      .getPending(key);
    google.script.run.withSuccessHandler(stale => {
      document.getElementById('warn').textContent =
        stale ? 'No data coming from the portal! Check the computer' : '';
    }).isStale(key);
  }
  google.script.url.getLocation(loc => {
    key = loc.parameter.key; load(); setInterval(load, 5000);
  });
</script>`;
