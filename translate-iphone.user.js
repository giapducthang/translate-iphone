// ==UserScript==
// @name         Dich Video iPhone
// @namespace    https://github.com/giapducthang/translate-iphone
// @description  Ket noi voi repo GitHub: tu tai, tu cap nhat va chay script dich video (main.js)
// @version      0.5.1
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

// Tai main.js tu tag cao nhat cua repo, luu trong may va chay. Ban moi bi loi thi tu quay ve ban truoc.
(async function () {
  'use strict';

  const REPO = 'giapducthang/translate-iphone';
  const CHECK_EVERY = 15 * 60 * 1000;
  const RETRY = 2 * 60 * 1000;
  const END = '// end of main.js';   // thieu dong nay la main.js tai chua het
  const top = window.self === window.top;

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
  async function latestTag(bad) {
    const t = Math.floor(Date.now() / 60000);
    let names;
    try {
      names = JSON.parse(await request(`https://api.github.com/repos/${REPO}/tags?per_page=100&t=${t}`)).map((x) => x.name);
    } catch (e) {   // API gioi han 60 lan / gio cho moi IP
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
  const newer = (a, b) => {
    const x = a.split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  const badList = async () => [].concat((await read('bad')) || []);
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
    running: null,
    async check(force) {
      const last = (await read('checked')) || 0;
      if (!force && Date.now() - last < CHECK_EVERY) return { updated: false };
      await write('checked', Date.now() - CHECK_EVERY + RETRY);
      const tag = await latestTag(await badList()), remote = tag.version, saved = await read('main');
      if (saved && !newer(remote, saved.version)) {
        await write('checked', Date.now());
        return { updated: !!loader.running && newer(saved.version, loader.running), version: saved.version, bad: tag.skipped };
      }
      const version = remote;
      let code;
      try { code = await request(`https://raw.githubusercontent.com/${REPO}/refs/tags/${encodeURIComponent(tag.name)}/main.js`); } catch (e) {
        throw e.status === 404 ? new Error(`tag ${tag.name} không có file main.js`) : e;
      }
      if (!code.trimEnd().endsWith(END)) throw new Error('main.js tải về chưa đủ, sẽ thử lại sau');
      compile(code);
      if (saved) await write('previous', saved);
      current = { version, code };
      await write('main', current);
      await write('checked', Date.now());
      return { updated: true, version };
    },
    async ready() {
      try { if ((await read('good')) !== loader.running) await write('good', loader.running); } catch (e) { }
    },
    async fail(e) {
      if (await strike(loader.running, e)) toast('Bản mới bị lỗi nên đã được gỡ. Hãy tải lại trang để dùng bản trước.', 8000);
    },
  };

  // Tra ve true neu ban nay da loi hai lan va bi go bo
  async function strike(version, e) {
    console.error('[Translate iPhone] ban', version, 'loi', e);
    if (!top || (await read('good')) === version) return false;
    const s = (await read('strikes')) || {}, n = s.version === version ? s.n + 1 : 1;
    await write('strikes', { version, n });
    if (n < 2) return false;
    const previous = await read('previous'), bad = await badList();
    await write('bad', [...bad.filter((v) => v !== version), version].slice(-20));
    const saved = await read('main');
    if (saved && saved.version !== version) return false;
    await write('main', previous && previous.version !== version && !bad.includes(previous.version) ? previous : null);
    return true;
  }

  function run(item) {
    loader.running = item.version;
    compile(item.code)(GM, loader);
  }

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
    if (previous && previous.version !== failed && !(await badList()).includes(previous.version)) {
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
