// ==UserScript==
// @name         Translate iPhone
// @namespace    https://github.com/giapducthang/translate-iphone
// @description  Ket noi voi repo GitHub: tu tai, tu cap nhat va chay script dich video (main.js)
// @version      1.0.0
// @match        *://*/*
// @run-at       document-start
// @inject-into  content
// @grant        GM.xmlHttpRequest
// @grant        GM.getValue
// @grant        GM.setValue
// @updateURL    https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js
// @downloadURL  https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js
// ==/UserScript==

/* File nay chi cai MOT LAN. Phan dich nam trong main.js tren repo.
 *
 * Moi lan mo trang:
 *   1. Chay ngay ban main.js da luu trong may (khong phai cho mang).
 *   2. Neu da qua CHECK_EVERY, doc dong dau cua main.js tren GitHub: "// version: x.y.z".
 *   3. So phien ban tren repo cao hon thi tai ve, kiem tra, luu lai. Lan mo trang sau se dung ban moi.
 * Ban moi bi loi ngay khi khoi dong thi tu quay ve ban truoc do. */
(async function () {
  'use strict';

  const MAIN = 'https://raw.githubusercontent.com/giapducthang/translate-iphone/main/main.js';
  const CHECK_EVERY = 15 * 60 * 1000;
  const END = '// end of main.js';   // dong cuoi cua main.js: thieu dong nay nghia la tai chua het
  const top = window.self === window.top;

  const read = async (key) => {
    try { return JSON.parse((await GM.getValue(key, 'null')) || 'null'); } catch (e) { return null; }
  };
  const write = (key, value) => GM.setValue(key, JSON.stringify(value));

  function request(range) {
    return new Promise((ok, no) => {
      GM.xmlHttpRequest({
        method: 'GET', url: `${MAIN}?t=${Math.floor(Date.now() / 60000)}`, responseType: 'text', timeout: 30000,
        headers: range ? { Range: range } : {},
        onload: (r) => (r.status === 200 || r.status === 206 ? ok(String(r.response || r.responseText || ''))
          : no(new Error(r.status === 404 ? 'không thấy main.js trên repo (repo phải để công khai)' : 'GitHub trả về HTTP ' + r.status))),
        onerror: () => no(new Error('không kết nối được GitHub')),
        ontimeout: () => no(new Error('GitHub phản hồi quá lâu')),
      });
    });
  }
  const versionOf = (code) => {
    const m = /^\s*\/\/ version:\s*(\d+(?:\.\d+)*)/.exec(code);
    if (!m) throw new Error('main.js thiếu dòng đầu "// version: x.y.z"');
    return m[1];
  };
  const newer = (a, b) => {   // a > b ?
    const x = a.split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  const compile = (code) => new Function('GM', 'LOADER', code);

  function toast(text, ms) {
    if (!top || !document.documentElement) return;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;left:16px;right:16px;top:calc(16px + env(safe-area-inset-top));z-index:2147483647;pointer-events:none';
    const box = document.createElement('div');
    box.style.cssText = 'max-width:360px;margin:0 auto;padding:12px 16px;border-radius:14px;border:2px solid #ffd60a;background:#111;color:#fff;font:15px/1.4 -apple-system,system-ui,sans-serif;text-align:center';
    box.textContent = text;
    host.attachShadow({ mode: 'open' }).appendChild(box);
    document.documentElement.appendChild(host);
    setTimeout(() => host.remove(), ms || 5000);
  }

  let current = await read('main');
  const loader = {
    version: '1.0.0',
    running: null,   // phien ban dang chay tren trang nay
    // force: nguoi dung tu bam kiem tra. Tra ve {updated, version}
    async check(force) {
      const last = (await read('checked')) || 0;
      if (!force && Date.now() - last < CHECK_EVERY) return { updated: false };
      await write('checked', Date.now());
      const saved = await read('main'), bad = await read('bad');
      const remote = versionOf(await request('bytes=0-199'));
      if (saved && !newer(remote, saved.version)) {
        // tab khac co the da tai ban moi roi
        return { updated: !!loader.running && newer(saved.version, loader.running), version: saved.version };
      }
      if (bad === remote) return { updated: false, version: saved && saved.version, bad: remote };
      const code = await request();
      const version = versionOf(code);
      if (!code.trimEnd().endsWith(END)) throw new Error('main.js tải về chưa đủ, sẽ thử lại sau');
      compile(code);   // loi cu phap thi dung o day, ban cu van giu nguyen
      if (saved) await write('previous', saved);
      current = { version, code };
      await write('main', current);
      return { updated: true, version };
    },
  };

  function run(item) {
    loader.running = item.version;
    compile(item.code)(GM, loader);
  }

  if (!current) {
    // lan dau: tai ve roi chay luon
    if (!top) return;
    try {
      await loader.check(true);
      run(current);
      toast(`Đã kết nối GitHub, đang dùng bản ${current.version}. Hãy tải lại trang trước khi dịch video.`, 8000);
    } catch (e) {
      console.error('[Translate iPhone]', e);
      toast('Translate iPhone: ' + e.message, 8000);
    }
    return;
  }

  try { run(current); } catch (e) {
    console.error('[Translate iPhone] ban', current.version, 'loi, quay ve ban truoc', e);
    const previous = await read('previous');
    await write('bad', current.version);
    if (previous && previous.version !== current.version) {
      await write('main', previous);
      try { run(previous); toast(`Bản ${current.version} bị lỗi, đã quay về bản ${previous.version}.`); } catch (err) { console.error(err); }
    }
  }

  if (top) {
    setTimeout(async () => {
      try {
        const r = await loader.check(false);
        if (r.updated) toast(`Đã tải bản ${r.version}. Bản mới sẽ chạy khi bạn tải lại trang.`);
      } catch (e) { console.warn('[Translate iPhone] kiem tra cap nhat:', e.message); }
    }, 1500);
  }
})();
