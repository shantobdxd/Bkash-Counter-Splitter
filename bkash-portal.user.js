// ==UserScript==
// @name         bKash Portal to Google Sheet
// @version      2.0
// @match        https://merchantportal.bkash.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      script.google.com
// @connect      script.googleusercontent.com
// ==/UserScript==

(function () {
  'use strict';

  // ===== Change these two lines =====
  const URL_ = 'PASTE-WEB-APP-URL-HERE';          // ends with /exec
  const SECRET = 'PASTE-SECRET-CODE-HERE';        // the SECRET from Apps Script
  const EVERY = 30000;                        // refresh every 30 seconds

  // Do not pick up old payments made before the first run
  let start = GM_getValue('start', 0);
  if (!start) { start = Date.now() - 5 * 60000; GM_setValue('start', start); }
  let sent = GM_getValue('sent', []);
  let busy = false;

  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99999;padding:8px 12px;border-radius:6px;color:#fff;font:14px sans-serif';
  document.body.appendChild(badge);
  const status = (text, ok) => {
    badge.textContent = text;
    badge.style.background = ok ? '#188038' : '#d93025';
  };

  function toTime(s) {
    const m = s.match(/^(\d\d)\/(\d\d)\/(\d{4})\s+(\d\d):(\d\d)\s*([AP])M$/i);
    if (!m) return 0;
    const h = (Number(m[4]) % 12) + (m[6].toUpperCase() === 'P' ? 12 : 0);
    return new Date(Number(m[3]), m[2] - 1, Number(m[1]), h, Number(m[5])).getTime();
  }

  function readRows() {
    const list = [];
    document.querySelectorAll('tr, [role="row"]').forEach(row => {
      const c = Array.from(row.children, x => x.textContent.replace(/\s+/g, ' ').trim());
      const time = c.find(t => toTime(t));
      const trx = c.find(t => /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{10}$/.test(t));
      const amount = c.find(t => t.startsWith('৳'));
      if (!time || !trx || !amount || !c.includes('Payment')) return;
      list.push({
        time: time, trx: trx,
        amount: Number(amount.replace(/[^\d.]/g, '')),
        from: c.find(t => /^01[\dX]{9}$/.test(t)) || ''
      });
    });
    return list;
  }

  function send() {
    const rows = readRows().filter(r => toTime(r.time) >= start && !sent.includes(r.trx));
    GM_xmlhttpRequest({
      method: 'POST',
      url: URL_ + '?key=' + encodeURIComponent(SECRET),
      data: JSON.stringify({ rows: rows }),
      timeout: 30000,
      onload: res => {
        busy = false;
        if (res.responseText !== 'ok') return status('Sheet ' + res.status + ': ' + res.responseText.replace(/<style[\s\S]*?<\/style>|<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 200), false);
        sent = sent.concat(rows.map(r => r.trx)).slice(-500);
        GM_setValue('sent', sent);
        status('Sync OK ' + new Date().toLocaleTimeString(), true);
      },
      onerror: () => { busy = false; status('Internet/URL problem', false); },
      ontimeout: () => { busy = false; status('Sheet is not responding', false); }
    });
  }

  function tick() {
    if (busy) return;
    const btn = Array.from(document.querySelectorAll('button'))
      .find(b => /Refresh\s+Data/i.test(b.textContent));
    if (!btn) return status('Refresh Data button not found. Check login/Dashboard', false);
    busy = true;
    btn.click();
    setTimeout(send, 5000);   // time for the table to update
  }

  setInterval(tick, EVERY);
  setTimeout(tick, 3000);
})();
