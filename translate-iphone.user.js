// ==UserScript==
// @name         Dich Video iPhone
// @namespace    https://github.com/giapducthang/translate-iphone
// @description  Ket noi voi repo GitHub: tu tai, tu cap nhat va chay script dich video (main.js)
// @version      0.1.1
// @match        *://*/*
// @run-at       document-start
// @inject-into  content
// @grant        GM.xmlHttpRequest
// @grant        GM.getValue
// @grant        GM.setValue
// @updateURL    https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js
// @downloadURL  https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js
// @license      PolyForm-Noncommercial-1.0.0
// ==/UserScript==

/* File nay chi cai MOT LAN. Phan dich nam trong main.js tren repo.
 *
 * Moi lan mo trang:
 *   1. Chay ngay ban main.js da luu trong may (khong phai cho mang).
 *   2. Neu da qua CHECK_EVERY, doc danh sach tag cua repo va lay tag cao nhat dang v1.2.3 (hoac 1.2.3).
 *   3. Tag cao hon ban dang co thi tai main.js TAI DUNG TAG DO, kiem tra, luu lai. Lan mo trang sau se dung ban moi.
 * Sua main.js ma chua gan tag thi iPhone khong nhan gi ca.
 * Ban moi loi hai lan khi chua tung chay duoc tren may nay thi tu quay ve ban truoc do (hoac ban cao nhat con lai).
 * main.js bao ket qua qua LOADER.ready() khi giao dien da hien, LOADER.fail(loi) khi khong dung duoc giao dien. */
(async function () {
  'use strict';

  const REPO = 'giapducthang/translate-iphone';
  const CHECK_EVERY = 15 * 60 * 1000;
  const RETRY = 2 * 60 * 1000;       // kiem tra that bai (mat mang...) thi som thu lai
  const END = '// end of main.js';   // dong cuoi cua main.js: thieu dong nay nghia la tai chua het
  const top = window.self === window.top;

  // Tien to rieng: bo qua ban 0.6.x da luu truoc khi danh so lai tu 0.1.0
  const KEEP = 'tag:';
  const read = async (key) => {
    try { return JSON.parse((await GM.getValue(KEEP + key, 'null')) || 'null'); } catch (e) { return null; }
  };
  const write = (key, value) => GM.setValue(KEEP + key, JSON.stringify(value));

  function request(url) {
    return new Promise((ok, no) => {
      const fail = (text, status) => no(Object.assign(new Error(text), { status }));
      GM.xmlHttpRequest({
        method: 'GET', url, responseType: 'text', timeout: 30000,
        onload: (r) => (r.status === 200 ? ok(String(r.response || r.responseText || '')) : fail('GitHub trả về HTTP ' + r.status, r.status)),
        onerror: () => fail('không kết nối được GitHub'),
        ontimeout: () => fail('GitHub phản hồi quá lâu'),
      });
    });
  }
  // Tag cao nhat theo so phien ban, tru nhung ban da biet la loi. Tag khong phai dang so (vi du v1.0-beta) duoc bo qua.
  async function latestTag(bad) {
    const t = Math.floor(Date.now() / 60000);   // tranh bo nho dem cu
    let names;
    try {
      names = JSON.parse(await request(`https://api.github.com/repos/${REPO}/tags?per_page=100&t=${t}`)).map((x) => x.name);
    } catch (e) {
      // API gioi han 60 lan / gio cho moi dia chi IP (mang di dong hay dung chung IP): doc trang tags.atom thay the
      let atom;
      try { atom = await request(`https://github.com/${REPO}/tags.atom?t=${t}`); } catch (err) {
        throw err.status === 404 ? new Error('không thấy repo trên GitHub (repo phải để công khai)') : err;
      }
      names = [...atom.matchAll(/\/releases\/tag\/([^"<\s]+)"/g)].map((m) => decodeURIComponent(m[1]));
    }
    let best = null, top = null;
    for (const name of names) {
      const m = /^v?(\d+(?:\.\d+)*)$/i.exec(name);
      if (!m) continue;
      if (!top || newer(m[1], top)) top = m[1];
      if (!bad.includes(m[1]) && (!best || newer(m[1], best.version))) best = { name, version: m[1] };
    }
    if (!top) throw new Error('repo chưa có tag phiên bản nào (ví dụ v0.1.0)');
    if (!best) throw new Error('các bản trên GitHub đều bị lỗi trên máy này, hãy chờ bản mới');
    return { ...best, skipped: newer(top, best.version) ? top : null };
  }
  const newer = (a, b) => {   // a > b ?
    const x = a.split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  const badList = async () => [].concat((await read('bad')) || []);   // ban cu cua file nay luu mot chuoi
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
    version: '0.1.1',
    running: null,   // phien ban dang chay tren trang nay
    // force: nguoi dung tu bam kiem tra. Tra ve {updated, version}
    async check(force) {
      const last = (await read('checked')) || 0;
      if (!force && Date.now() - last < CHECK_EVERY) return { updated: false };
      await write('checked', Date.now() - CHECK_EVERY + RETRY);   // tab khac khong hoi cung luc; thanh cong moi tinh du CHECK_EVERY
      const tag = await latestTag(await badList()), remote = tag.version, saved = await read('main');
      if (saved && !newer(remote, saved.version)) {
        await write('checked', Date.now());
        // tab khac co the da tai ban moi roi
        return { updated: !!loader.running && newer(saved.version, loader.running), version: saved.version, bad: tag.skipped };
      }
      const version = remote;
      let code;
      try { code = await request(`https://raw.githubusercontent.com/${REPO}/refs/tags/${encodeURIComponent(tag.name)}/main.js`); } catch (e) {
        throw e.status === 404 ? new Error(`tag ${tag.name} không có file main.js`) : e;
      }
      if (!code.trimEnd().endsWith(END)) throw new Error('main.js tải về chưa đủ, sẽ thử lại sau');
      compile(code);   // loi cu phap thi dung o day, ban cu van giu nguyen
      if (saved) await write('previous', saved);
      current = { version, code };
      await write('main', current);
      await write('checked', Date.now());
      return { updated: true, version };
    },
    // giao dien da hien: ban nay chay duoc tren may nay, tu gio loi tren mot trang la chi rieng trang do
    async ready() {
      try { if ((await read('good')) !== loader.running) await write('good', loader.running); } catch (e) { /* bo qua */ }
    },
    async fail(e) {
      if (await strike(loader.running, e)) toast('Bản mới bị lỗi nên đã được gỡ. Hãy tải lại trang để dùng bản trước.', 8000);
    },
  };

  // Ghi mot lan loi. Du hai lan ma chua tung chay duoc thi bo ban do. Tra ve true neu da bo.
  async function strike(version, e) {
    console.error('[Translate iPhone] ban', version, 'loi', e);
    if (!top || (await read('good')) === version) return false;
    const s = (await read('strikes')) || {}, n = s.version === version ? s.n + 1 : 1;
    await write('strikes', { version, n });
    if (n < 2) return false;
    const previous = await read('previous'), bad = await badList();
    await write('bad', [...bad.filter((v) => v !== version), version].slice(-20));
    const saved = await read('main');
    if (saved && saved.version !== version) return false;   // tab khac da tai ban moi hon roi
    await write('main', previous && previous.version !== version && !bad.includes(previous.version) ? previous : null);
    return true;
  }

  function run(item) {
    loader.running = item.version;
    compile(item.code)(GM, loader);
  }

  // lan dau, hoac ban duy nhat trong may bi loi: tai ve roi chay luon
  async function first() {
    if (!top) return;
    try {
      await loader.check(true);
      run(current);
      toast(`Đã kết nối GitHub, đang dùng bản ${current.version}. Hãy tải lại trang trước khi dịch video.`, 8000);
    } catch (e) {
      console.error('[Translate iPhone]', e);
      toast('Translate iPhone: ' + e.message, 8000);
    }
  }
  if (!current) return first();

  // File ket noi cu (ten "Translate iPhone") hoac script dich-video cu con cai: go nut cua no de khong hien hai nut
  if (top) {
    let rounds = 0, told = false;
    const sweep = setInterval(() => {
      if (++rounds > 60) clearInterval(sweep);
      const uis = [...document.documentElement.children].filter((e) => e.shadowRoot && /Tiếng trong video/.test(e.shadowRoot.textContent));
      for (const e of uis) {
        if (e.shadowRoot.textContent.includes(`Phiên bản ${loader.running} `) || /Đang kiểm tra|Đã tải bản|Đang là bản|Lỗi:|bị lỗi/.test(e.shadowRoot.textContent)) continue;
        e.remove();
        if (!told) { told = true; toast('Còn script dịch cũ. Hãy tắt "Translate iPhone" trong Userscripts, chỉ để lại "Dich Video iPhone".', 9000); }
      }
    }, 1000);
  }

  try { run(current); } catch (e) {
    const failed = current.version, gone = await strike(failed, e), previous = await read('previous');
    if (previous && previous.version !== failed && !(await badList()).includes(previous.version)) {   // trang nay van dung duoc ban truoc
      try { run(previous); if (gone) toast(`Bản ${failed} bị lỗi, đã quay về bản ${previous.version}.`); } catch (err) { console.error(err); }
    } else if (gone) return first();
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
