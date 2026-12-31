// Translate iPhone. Copyright (c) 2026 giapducthang. Giay phep: MIT (xem file LICENSE).
// Phien ban lay theo tag cua repo (vi du v0.1.0), khong ghi trong file nay.

/* Nhan dang giong noi: https://github.com/dkaraush/tinyasr (Apache-2.0), tai ve khi bam Bat dau.
 * Dich: diem truy cap web cong khai (khong chinh thuc) cua Google Dich. Chi CHU duoc gui di, khong gui am thanh.
 *
 * Thu tu lay loi thoai:
 *   1. Phu de co san trong video
 *   2. Tai rieng am thanh cua file MP4 hoac luong HLS (.m3u8), nhan dang truoc khi xem toi
 *   3. Trinh phat kieu blob: (YouTube, hls.js...): chep phan am thanh ma trang nap vao trinh phat (MSE) */
(function () {
  'use strict';

  const updater = typeof LOADER !== 'undefined' ? LOADER : null;   // do translate-iphone.user.js truyen vao
  // Hai file ket noi cung bat (vi du cai lai sau khi doi ten): chi ban chay truoc hoat dong
  const owner = updater || {};
  if (window.__translateVideoIPhone && window.__translateVideoIPhone !== owner) return;
  window.__translateVideoIPhone = owner;
  const BASE = 'https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/';
  const RATE = 16000;
  const AHEAD = 60;       // nhan dang truoc bao nhieu giay
  const MP4_STEP = 10;    // moi lan lay bao nhieu giay tu file MP4
  const GM_CHUNK = 1 << 20;

  const MODELS = {
    'en-ru-uk': ['en', 'ru', 'uk'], ja: ['ja'], ko: ['ko'], zh: ['zh-Hans', 'zh-Hant'], yue: ['yue'],
    'en-es-it-pt': ['es', 'it', 'pt'], 'fr-de': ['fr', 'de'], vi: ['vi'], 'th-lo': ['th', 'lo'], 'id-ms': ['id', 'ms'],
    ar: ['ar'], 'hi-mr-ur': ['hi', 'mr', 'ur'], 'tr-az': ['tr', 'az'], 'pl-cs-sk': ['pl', 'cs', 'sk'], 'en-km': ['km'],
    my: ['my'], fa: ['fa'], he: ['he'], el: ['el'], 'nl-sv-no-da-is-af': ['nl', 'sv', 'no-Bokmål', 'da', 'is', 'af'],
    'hu-fi-et': ['hu', 'fi', 'et'], 'ro-sq': ['ro', 'sq'], 'bg-sr-hr-bs-sl-mk': ['bg', 'sr', 'hr', 'bs', 'sl', 'mk'],
    'lt-lv': ['lt', 'lv'], 'ka-hy': ['ka', 'hy'], 'ta-te-kn-ml': ['ta', 'te', 'kn', 'ml'], bn: ['bn'],
    'gu-bn-pa-si-or-as': ['gu', 'pa', 'si'], 'kk-ky': ['kk', 'ky'], mn: ['mn'], am: ['am'], be: ['be'],
  };
  const TARGETS = ['vi', 'en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'th', 'lo', 'km', 'id', 'ms', 'fr', 'de', 'es', 'pt', 'it',
    'ru', 'uk', 'pl', 'nl', 'sv', 'cs', 'tr', 'ar', 'hi'];
  const modelOf = (lang) => Object.keys(MODELS).find((k) => MODELS[k].includes(lang));
  const googleCode = (l) => ({ 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', 'no-Bokmål': 'no', he: 'iw' }[l] || l);
  const baseLang = (l) => String(l || '').toLowerCase().split(/[-_]/)[0];
  const langName = (l) => {
    if (l === 'auto') return 'Tự động';
    try { return new Intl.DisplayNames(['vi'], { type: 'language' }).of(l === 'no-Bokmål' ? 'nb' : l); } catch (e) { return l; }
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------------------------------------------------------- cai dat
  const LOOK = { icon: 'svg:translate', image: '', label: 'Dịch', color: '#ffd84a', active: '#6be675', size: 48, alpha: 1, shape: 'round', ring: true };
  const SUBS = { subColor: '#ffffff', subNow: '#ffd84a', subOrig: '#c9d8ff', subBg: '#000000', subBgA: 0.62, subBack: 'box', subEdge: 'none', subEdgeColor: '#000000', subRadius: 10, subCase: 'none',
    subSize: 17, subWeight: 600, subFont: 'system', subMode: 'fill', subPos: 0, subWidth: 94 };
  const cfg = { src: 'auto', dst: 'vi', dual: false, full: true, via: 'google', mine: [], x: 0.04, y: 0.8, ...LOOK, ...SUBS };   // x, y: vi tri nut (0..1)
  let lookRev = 0;   // tang moi khi doi giao dien, de phu de ve lai
  const hasGM = typeof GM !== 'undefined' && GM;
  const dirty = new Set();   // muc da doi trong trang nay nhung chua ghi xong
  const setCfg = (o) => { for (const k in o) { cfg[k] = o[k]; dirty.add(k); } };
  const storedCfg = async () => { const o = JSON.parse((await GM.getValue('cfg', '{}')) || '{}'); return o && typeof o === 'object' ? o : {}; };
  async function loadCfg() {
    try { const o = await storedCfg(); for (const k in o) if (!dirty.has(k)) cfg[k] = o[k]; } catch (e) { /* mac dinh */ }
    if (cfg.src !== 'auto' && !modelOf(cfg.src)) cfg.src = 'auto';
    if (cfg.icon === '文A') cfg.icon = LOOK.icon;
    if (cfg.subFont === 'narrow') cfg.subFont = 'oswald';
    if (!Array.isArray(cfg.mine)) cfg.mine = [];
  }
  let saving = Promise.resolve();
  function saveCfg() {   // tab khac co the vua luu: doc ban moi nhat roi chi ghi de nhung muc doi o day
    return (saving = saving.then(async () => {
      try {
        const mine = [...dirty].map((k) => [k, cfg[k]]);
        if (!mine.length) return;
        await GM.setValue('cfg', JSON.stringify({ ...(await storedCfg().catch(() => ({}))), ...Object.fromEntries(mine) }));
        for (const [k, v] of mine) if (cfg[k] === v) dirty.delete(k);
      } catch (e) { /* bo qua */ }
    }));
  }

  // ---------------------------------------------------------------- SHA-256, dung de ky tin nhan giua cac khung (trang http khong co crypto.subtle)
  const SHA = (() => {
    const root = (p, k) => { const v = p ** (1 / k); return ((v - Math.floor(v)) * 4294967296) | 0; }, K = [], H = [];
    for (let n = 2; K.length < 64; n++) { let ok = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { ok = false; break; } if (ok) { if (H.length < 8) H.push(root(n, 2)); K.push(root(n, 3)); } }
    return { K, H };
  })();
  function sha256(text) {
    const m = new TextEncoder().encode(text), n = ((m.length + 8) >> 6) + 1, b = new Uint8Array(n * 64), v = new DataView(b.buffer), w = new Int32Array(64), h = SHA.H.slice();
    b.set(m); b[m.length] = 128; v.setUint32(b.length - 4, m.length * 8); v.setUint32(b.length - 8, Math.floor(m.length / 536870912));
    const rot = (x, c) => (x >>> c) | (x << (32 - c));
    for (let o = 0; o < b.length; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4);
      for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10)); }
      let [a, c, d, e, f, g, j, k] = h;
      for (let i = 0; i < 64; i++) {
        const p = (k + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & j)) + SHA.K[i] + w[i]) | 0, q = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
        k = j; j = g; g = f; f = (e + p) | 0; e = d; d = c; c = a; a = (p + q) | 0;
      }
      [a, c, d, e, f, g, j, k].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
    }
    return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');

  // Khung giao dien: trang web khong nhin vao trong duoc (closed), va chi nhan cu cham that cua nguoi dung
  function sealed(host) {
    const root = host.attachShadow({ mode: 'closed' });
    for (const t of ['click', 'pointerdown', 'pointerup', 'input', 'change', 'keydown']) root.addEventListener(t, (e) => { if (!e.isTrusted) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    return root;
  }

  // ---------------------------------------------------------------- mang
  // fetch cua trang truoc (co Referer, cookie); bi CORS / CSP chan thi qua GM.xmlHttpRequest
  const viaGM = new Set();
  const WHOLE = 100e6, GM_WHOLE = 24e6;   // may chu khong cho tai tung phan: chi nhan ca file neu nho hon muc nay
  const tooBig = () => Object.assign(new Error('máy chủ không cho tải từng phần, mà video lại quá lớn để tải cả file'), { final: true });
  // dia chi trong mang noi bo (bo dinh tuyen, may khac trong nha)
  const inner = (h) => {
    h = String(h).toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (h.includes(':')) return /^::|^f[cd]|^fe[89ab]/.test(h);
    return !h.includes('.') || /\.(local|localhost|lan|home|internal|intranet|home\.arpa)$/.test(h) || (/^[\d.]+$/.test(h) && /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(h));
  };
  // Dia chi video do trang dua ra, nen khong de mot trang ngoai Internet muon tien ich goi vao mang nha
  function allowed(url) {
    const u = new URL(url, location.href);
    if (!/^https?:$/.test(u.protocol)) return false;
    return !inner(u.hostname) || (!!location.hostname && inner(location.hostname));
  }
  function gmGet(url, headers, type, ranged) {
    return new Promise((ok, no) => {
      if (!hasGM || !GM.xmlHttpRequest) return no(new Error('không có GM.xmlHttpRequest'));
      if (!allowed(url)) return no(Object.assign(new Error('địa chỉ video nằm trong mạng nội bộ nên bị chặn'), { final: true }));
      let ctl = null;
      const d = {
        method: 'GET', url, headers: headers || {}, responseType: type, timeout: 60000,
        onload: (r) => (r.status >= 200 && r.status < 300
          ? ok({ status: r.status, body: r.response }) : no(new Error(r.status ? 'HTTP ' + r.status : 'lỗi mạng'))),
        onerror: () => no(new Error('lỗi mạng')), ontimeout: () => no(new Error('quá thời gian')),
      };
      // xin mot phan ma may chu tra ca file: file lon thi ngat ngay khi vua nhan tieu de
      if (ranged) d.onreadystatechange = (r) => {
        if (r.readyState < 2 || r.readyState > 3 || r.status !== 200) return;
        const n = /^content-length:\s*(\d+)/im.exec(r.responseHeaders || '');
        if (n && Number(n[1]) <= GM_WHOLE) return;
        no(tooBig());
        try { if (ctl && ctl.abort) ctl.abort(); } catch (e) { /* bo qua */ }
      };
      ctl = GM.xmlHttpRequest(d);
    });
  }
  // doc het noi dung nhung dung lai neu vuot qua muc cho phep
  async function readAll(r) {
    const n = Number(r.headers.get('content-length')) || 0;
    if (n > WHOLE) { r.body.cancel().catch(() => {}); throw tooBig(); }
    const rd = r.body.getReader(), parts = [];
    for (let k = 0; ;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value); k += value.length;
      if (k > WHOLE) { rd.cancel().catch(() => {}); throw tooBig(); }
    }
    return new Blob(parts).arrayBuffer();
  }
  async function get(url, type, range) {
    const host = new URL(url, location.href).host;
    const headers = range ? { Range: `bytes=${range[0]}-${range[1] - 1}` } : {};
    if (!viaGM.has(host)) {
      try {
        const r = await fetch(url, { headers });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        if (range && r.status === 200) return { status: 200, body: await readAll(r) };
        return { status: r.status, body: type === 'text' ? await r.text() : await r.arrayBuffer() };
      } catch (e) {
        if (!hasGM || e.final) throw e;
        const res = await gmRanges(url, type, range, headers);
        viaGM.add(host);
        return res;
      }
    }
    return gmRanges(url, type, range, headers);
  }
  // Userscripts chuyen du lieu nhi phan qua mang so, nen chia nho de do ton RAM
  async function gmRanges(url, type, range, headers) {
    if (!range || range[1] - range[0] <= GM_CHUNK) return gmGet(url, headers, type, !!range);
    const out = new Uint8Array(range[1] - range[0]);
    let n = 0;
    while (n < out.length) {
      const a = range[0] + n, b = Math.min(range[1], a + GM_CHUNK);
      const r = await gmGet(url, { Range: `bytes=${a}-${b - 1}` }, type, true);
      if (r.status !== 206) return r;
      const u = new Uint8Array(r.body);
      out.set(u, n); n += u.length;
      if (u.length < b - a) break;
    }
    return { status: 206, body: out.buffer.slice(0, n) };
  }
  let kept = null;   // file may chu tra nguyen ca: giu lai dung tiep, khong tai lai moi 10 giay
  const fetchBytes = async (url, range) => {
    if (range && kept && kept.url === url) return kept.u.subarray(range[0], range[1]);
    const r = await get(url, 'arraybuffer', range);
    const u = new Uint8Array(r.body);
    if (!range || r.status !== 200) return u;
    kept = { url, u };
    return u.subarray(range[0], range[1]);
  };

  // Kich thuoc va dau van tay (SHA-256, 32 ky tu dau) cua cac file tai ve. Doi ma commit ghim o tren thi phai tinh lai bang nay.
  const SUMS = {
    'web/tinyasr.wasm': '885977:feaf674f85b66ff80243397f3c10f103',
    'web/tinyasr-relaxed.wasm': '881201:02f5b68c069a71596817992adfdfeb16',
    'models/tinylid.bin.gz': '3878012:3c5a84e8ef21c8245f07a9fe1f3ea2c0',
    'models/silero_vad.onnx.gz': '1936861:4f4fd094f7d05a852d037c5c190c91fd',
    'models/en-ru-uk.tzf.gz': '33400935:5215d4e6c90b9c119f1267862d83833b',
    'models/ja.tzf.gz': '38764152:a45ae9ceefd835f445129186d305162e',
    'models/ko.tzf.gz': '37771646:90628502ceb88b0d06f7d47a0d01f2a2',
    'models/zh.tzf.gz': '37248441:5c381dab6ed388ac485c957835e3fe0d',
    'models/yue.tzf.gz': '39728127:8e7cce5aed5c546930259bb7f0eb5073',
    'models/en-es-it-pt.tzf.gz': '32201841:7f2dcfcf16abd076769291aff538afa4',
    'models/fr-de.tzf.gz': '32274593:bad824503ae2250abab9004e36e86374',
    'models/vi.tzf.gz': '36794081:3181dd5e2382c447fb09e204b90dd43f',
    'models/th-lo.tzf.gz': '36804890:eb8454822468b5d6b84846cd51ad92b1',
    'models/id-ms.tzf.gz': '31307751:6182c427226c7ac59e92690fb86cde84',
    'models/ar.tzf.gz': '31288207:5fe1ead077de58c3ad899b9ca8f25bf6',
    'models/hi-mr-ur.tzf.gz': '31845599:5f537351717b1770462a9d5b5c073e02',
    'models/tr-az.tzf.gz': '31313514:84120b4649fa4d0d44888ef149d03cac',
    'models/pl-cs-sk.tzf.gz': '31813790:571550b959e5214de3d8426db75cf108',
    'models/en-km.tzf.gz': '30127841:3c967ecf85208ef859f8610084df306b',
    'models/my.tzf.gz': '35838550:d0deec7b8c745e5f66424c3b98e745d3',
    'models/fa.tzf.gz': '35815700:aaec798b1752cac92070a21f76ade1eb',
    'models/he.tzf.gz': '37799563:dcda824d137c690816796803af6dfcca',
    'models/el.tzf.gz': '35845004:d3f8672c1908d2bcc34c92ee33b32ea8',
    'models/nl-sv-no-da-is-af.tzf.gz': '38278216:f3953e13b986071c11fc333ae6d9ca97',
    'models/hu-fi-et.tzf.gz': '37774766:1a9748a89206e1dd0d34111d36e9c26e',
    'models/ro-sq.tzf.gz': '36809390:3ded1e7a2330cf38ebabbf1521d90f91',
    'models/bg-sr-hr-bs-sl-mk.tzf.gz': '36792926:633afa5ce0d5f8395bf340c40d74135e',
    'models/lt-lv.tzf.gz': '36807639:908d833e27a77289c20ff114b9567e45',
    'models/ka-hy.tzf.gz': '36813389:28977ea8f4dae34968e1bc8f717dc8c3',
    'models/ta-te-kn-ml.tzf.gz': '38749394:650a602c38c3472f0edc7aed79419fa0',
    'models/bn.tzf.gz': '35834382:acf676cdf33b97072f83224a5af7af10',
    'models/gu-bn-pa-si-or-as.tzf.gz': '38290793:5199fb8981ed019731d7baa1b0780436',
    'models/kk-ky.tzf.gz': '37766871:8cebf29c2f128fbbeed46a93681f4730',
    'models/mn.tzf.gz': '36715471:4ad0c074a4996f2e7de27a96504b5967',
    'models/am.tzf.gz': '36730123:51a75b6df8bdc1b1d220015c5a984949',
    'models/be.tzf.gz': '36771925:550c75a2e67f7d9a8f9a294a30d174ea',
    'lite.wasm': '25729:b20b7c176b233ae9340f199b99b8fd7e',
    'en-vi/lex.bin.gz': '2153958:8403d50ebd9c9e891256cd2ef86f34a7',
    'en-vi/vocab.spm.gz': '401426:df6ed0fde3772757d1b330395e199b32',
    'en-vi/model.bin.gz': '24227783:570a10ff90f06cfbc9b8062759f5b64b',
  };
  async function intact(path, raw) {
    const [size, sum] = (SUMS[path] || '').split(':');
    if (!size) return raw.byteLength > 0;
    if (raw.byteLength !== Number(size)) return false;
    let d;
    try { d = await crypto.subtle.digest('SHA-256', raw); } catch (e) { return true; }   // trang http, hoac Safari khong nhan du lieu nay: chi so kich thuoc
    return [...new Uint8Array(d, 0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('') === sum;
  }
  const CACHE = 'dich-video-tinyasr';
  const forget = async (path, base) => { try { await (await caches.open(CACHE)).delete((base || BASE) + path); } catch (e) { /* bo qua */ } };

  // File cua tinyasr: giu trong Cache Storage cua trang de lan sau khong tai lai.
  // Trang web cung ghi duoc vao kho nay, nen file lay ra luon phai kiem tra lai.
  async function asset(path, onProgress, base) {
    const url = (base || BASE) + path;
    let cache = null;
    try { cache = await caches.open(CACHE); } catch (e) { /* khong co cache */ }
    let raw = null;
    try { const hit = cache && await cache.match(url); if (hit) raw = await hit.arrayBuffer(); } catch (e) { /* tai lai */ }
    if (raw && !await intact(path, raw)) { raw = null; await forget(path, base); }
    if (!raw) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const total = Number(r.headers.get('content-length')) || 0;
        const rd = r.body.getReader(), parts = [];
        let n = 0;
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          parts.push(value); n += value.length;
          if (onProgress) onProgress(n, total);
        }
        raw = await new Blob(parts).arrayBuffer();
        if (!await intact(path, raw)) throw new Error('chưa tải đủ');
      } catch (e) {
        // CSP cua trang chan: tai tung MB qua GM
        const parts = [];
        for (let a = 0; ; a += GM_CHUNK) {
          let r;
          try { r = await gmGet(url, { Range: `bytes=${a}-${a + GM_CHUNK - 1}` }, 'arraybuffer'); } catch (err) {
            if (a && /416/.test(err.message)) break;
            throw new Error('không tải được ' + path + ' (' + err.message + ')');
          }
          parts.push(r.body);
          if (onProgress) onProgress(a + r.body.byteLength, 0);
          if (r.status === 200 || r.body.byteLength < GM_CHUNK) break;
        }
        raw = await new Blob(parts).arrayBuffer();
        if (!await intact(path, raw)) throw new Error('file ' + path + ' tải về bị thiếu hoặc hỏng, hãy thử lại');
      }
      try { if (cache) await cache.put(url, new Response(raw)); } catch (e) { /* het cho luu */ }
    }
    return raw;
  }

  // ---------------------------------------------------------------- nhan dang (chay trong Worker, hoac ngay tren trang)
  function gzipKit() {
    // Tu giai nen gzip: DecompressionStream cua Safari bao "Invalid type should be ArrayBuffer" khi goi tu extension
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const table = (lens) => {   // bang tra 15 bit: (ky hieu << 4) | do dai ma
      const count = new Uint16Array(16), next = new Uint16Array(16);
      let max = 1;
      for (const l of lens) if (l) { count[l]++; if (l > max) max = l; }
      for (let i = 1, c = 0; i < 16; i++) { c = (c + (i > 1 ? count[i - 1] : 0)) << 1; next[i] = c; }
      const t = new Uint16Array(1 << max);
      for (let v = 0; v < lens.length; v++) {
        const l = lens[v];
        if (!l) continue;
        let c = next[l]++, r = 0;
        for (let k = 0; k < l; k++) { r = (r << 1) | (c & 1); c >>= 1; }
        for (; r < t.length; r += 1 << l) t[r] = (v << 4) | l;
      }
      return { t, mask: t.length - 1 };
    };
    const gunzip = (raw, make) => {   // make(n): noi chua ket qua, mac dinh la mang moi
      const b = new Uint8Array(raw);
      if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
      let p = 10;
      if (b[3] & 4) p += 2 + b[p] + b[p + 1] * 256;
      if (b[3] & 8) while (b[p++]);
      if (b[3] & 16) while (b[p++]);
      if (b[3] & 2) p += 2;
      const e = b.length, size = (b[e - 4] | (b[e - 3] << 8) | (b[e - 2] << 16) | (b[e - 1] << 24)) >>> 0, out = make ? make(size) : new Uint8Array(size);
      let o = 0, hold = 0, n = 0, last = 0;
      const bits = (c) => { while (n < c) { if (p > e) throw new Error('file mô hình bị thiếu'); hold |= b[p++] << n; n += 8; } const v = hold & ((1 << c) - 1); hold >>>= c; n -= c; return v; };
      const sym = (h) => {
        if (p > e + 4) throw new Error('file mô hình bị thiếu');
        while (n < 15) { hold |= b[p++] << n; n += 8; }
        const v = h.t[hold & h.mask], l = v & 15;
        if (!l) throw new Error('file mô hình bị hỏng');
        hold >>>= l; n -= l;
        return v >> 4;
      };
      while (!last) {
        if (p > e) throw new Error('file mô hình bị thiếu');
        last = bits(1);
        const type = bits(2);
        if (type === 0) {
          p -= n >> 3; hold = 0; n = 0;
          const len = b[p] | (b[p + 1] << 8);
          p += 4; out.set(b.subarray(p, p + len), o); p += len; o += len;
          continue;
        }
        let lit, dist;
        if (type === 1) {
          const l = new Uint8Array(288).fill(8); l.fill(9, 144, 256); l.fill(7, 256, 280);
          lit = table(l); dist = table(new Uint8Array(30).fill(5));
        } else {
          const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Uint8Array(19);
          for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3);
          const h = table(cl), l = new Uint8Array(nl + nd);
          for (let i = 0; i < nl + nd;) {
            const v = sym(h);
            if (v < 16) l[i++] = v;
            else if (v === 16) { const c = l[i - 1]; for (let k = 3 + bits(2); k--;) l[i++] = c; }
            else i += v === 17 ? 3 + bits(3) : 11 + bits(7);
          }
          lit = table(l.subarray(0, nl)); dist = table(l.subarray(nl));
        }
        for (;;) {
          const v = sym(lit);
          if (o > size) throw new Error('file mô hình bị hỏng');
          if (v < 256) { out[o++] = v; continue; }
          if (v === 256) break;
          let len = LB[v - 257] + bits(LX[v - 257]);
          const d = sym(dist), back = DB[d] + bits(d < 4 ? 0 : (d >> 1) - 1);
          for (; len--; o++) out[o] = out[o - back];
        }
      }
      if (o !== out.length) throw new Error('file mô hình bị thiếu');
      return out;
    };
    return gunzip;
  }
  function engineMain(port) {
    let x, M = 0, F = 0;
    const gunzip = gzipKit();
    const mem = () => new Uint8Array(x.memory.buffer);
    const put = (b) => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; };
    const free = (a) => x.tinyasr_dealloc(a[0], a[1]);
    const str = (p) => { const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
    const pcm = (a, f) => {
      const p = x.tinyasr_alloc(a.length * 4);
      new Float32Array(x.memory.buffer, p, a.length).set(a);
      try { return f(p, a.length); } finally { x.tinyasr_dealloc(p, a.length * 4); }
    };
    const create = (lang, f) => {
      const l = put(new TextEncoder().encode(lang + '\0')), err = x.tinyasr_alloc(512);
      mem()[err] = 0;
      const h = f(l[0], err), e = str(err);
      free(l); x.tinyasr_dealloc(err, 512);
      if (!h) throw new Error(e || 'không khởi động được bộ nhận dạng');
      return h;
    };
    const drain = (id) => {
      for (let r; (r = x.tinyasr_file_next(F));) port.post({ type: 'words', id, words: JSON.parse(str(r)) });
    };
    const endFile = () => { if (F) x.tinyasr_file_free(F); F = 0; };
    const boot = (m) => {
      const wasm = m.relaxed && WebAssembly.validate(m.relaxed) ? m.relaxed : m.wasm;
      x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { now: () => performance.now() / 1000 } }).exports;
    };
    const into = (raw) => { let p = 0, k = 0; const o = gunzip(raw, (n) => { p = x.tinyasr_alloc(n); k = n; return new Uint8Array(x.memory.buffer, p, n); }); return p ? [p, k] : put(o); };
    let L = 0, C = 0, said = new Float32Array(0);   // doan ngon ngu: mo hinh, danh sach ngon ngu, phan co tieng noi da nghe
    const cmd = {
      lidinit(m) {
        boot(m);
        const a = into(m.lid), v = into(m.vad);
        L = x.tinylid_load(a[0], a[1]);
        if (!L || x.tinylid_set_vad(L, v[0], v[1]) !== 0) throw new Error('không nạp được bộ đoán ngôn ngữ');
        free(a); free(v);
        C = put(new TextEncoder().encode(m.langs + '\0'))[0];
        port.post({ type: 'ready' });
      },
      lid(m) {
        if (m.pcm.length) pcm(m.pcm, (p, n) => {
          const o = x.tinyasr_alloc(n * 4), k = Math.max(0, Number(x.tinylid_speech(L, p, n, o)));   // bo nhac, tieng on, im lang
          const all = new Float32Array(said.length + k);
          all.set(said); all.set(new Float32Array(x.memory.buffer, o, k), said.length); said = all;
          x.tinyasr_dealloc(o, n * 4);
        });
        let lang = '', p = 0;
        if (said.length) pcm(said, (a, n) => {
          const o = x.tinyasr_alloc(68);
          if (x.tinylid_detect(L, a, n, C, o + 4, 64, o) === 1) { lang = str(o + 4); p = new Float32Array(x.memory.buffer, o, 1)[0]; }
          x.tinyasr_dealloc(o, 68);
        });
        port.post({ type: 'lid', lang, p, sec: said.length / 16000 });
      },
      init(m) {
        boot(m);
        const a = into(m.asr), v = into(m.vad), err = x.tinyasr_alloc(256);
        mem()[err] = 0;
        M = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
        const e = str(err);
        free(a); free(v); x.tinyasr_dealloc(err, 256);
        if (!M) throw new Error(e || 'không nạp được mô hình');
        port.post({ type: 'ready' });
      },
      fstart(m) { endFile(); F = create(m.lang, (l, e) => x.tinyasr_file_new(M, l, 1, e, 512)); },
      fpush(m) {
        // tung doan 1 giay, tra ket qua ngay khi co
        for (let o = 0; o < m.pcm.length; o += 16000) {
          pcm(m.pcm.subarray(o, o + 16000), (p, n) => x.tinyasr_file_push(F, p, n));
          drain(m.id);
        }
        port.post({ type: 'ack', id: m.id });
      },
      fend(m) { x.tinyasr_file_finish(F); drain(m.id); endFile(); port.post({ type: 'ack', id: m.id }); },
    };
    port.on((m) => {
      try { cmd[m.type](m); } catch (e) { port.post({ type: 'error', text: String((e && e.message) || e) }); }
    });
    port.post({ type: 'hello' });
  }

  async function startEngine(onmsg) {
    try {
      const src = `${gzipKit}\n(${engineMain})({ post: (m) => postMessage(m), on: (f) => { onmessage = (e) => f(e.data); } })`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(url);
      await new Promise((ok, no) => {
        const t = setTimeout(() => no(new Error('timeout')), 3000);
        w.onerror = (e) => { clearTimeout(t); no(e); };
        w.onmessage = () => { clearTimeout(t); ok(); };
      }).catch((e) => { w.terminate(); throw e; });
      w.onerror = (e) => onmsg({ type: 'error', text: e.message || 'Worker lỗi' });
      w.onmessage = (e) => onmsg(e.data);
      return { kind: 'worker', send: (m, tr) => w.postMessage(m, tr || []), stop: () => w.terminate() };
    } catch (e) {
      // trang cam Worker (CSP): chay ngay tren trang
      let handler = null, dead = false;
      engineMain({ post: (m) => { if (!dead && m.type !== 'hello') setTimeout(() => dead || onmsg(m), 0); }, on: (f) => { handler = f; } });
      return { kind: 'page', send: (m) => setTimeout(() => dead || handler(m), 0), stop: () => { dead = true; handler = () => {}; } };
    }
  }

  // ---------------------------------------------------------------- tach AAC ra khoi MP4 / TS
  const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const u16 = (b, o) => (b[o] << 8) | b[o + 1];
  const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
  const cc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  function concat(parts) {
    let n = 0; for (const p of parts) n += p.length;
    const out = new Uint8Array(n); n = 0;
    for (const p of parts) { out.set(p, n); n += p.length; }
    return out;
  }
  function* boxes(b, from, to) {
    for (let o = from; o + 8 <= to;) {
      let size = u32(b, o), head = 8;
      if (size === 1) { size = u64(b, o + 8); head = 16; } else if (size === 0) size = to - o;
      if (size < head) return;
      yield { type: cc(b, o + 4), at: o, body: o + head, end: Math.min(to, o + size) };
      o += size;
    }
  }
  function find(b, from, to, path) {
    for (const x of boxes(b, from, to)) if (x.type === path[0]) return path.length === 1 ? x : find(b, x.body, x.end, path.slice(1));
    return null;
  }
  function adts(asc, len) {
    const n = len + 7;
    return new Uint8Array([0xff, 0xf1, ((asc.type - 1) << 6) | (asc.freq << 2) | (asc.ch >> 2),
      ((asc.ch & 3) << 6) | (n >> 11), (n >> 3) & 255, ((n & 7) << 5) | 31, 0xfc]);
  }
  function parseAsc(b, o) {
    let type = b[o] >> 3;
    const freq = ((b[o] & 7) << 1) | (b[o + 1] >> 7), ch = (b[o + 1] >> 3) & 15;
    if (type === 5 || type === 29) type = 2;   // HE-AAC: phan loi la AAC-LC
    if (type < 1 || type > 4 || freq > 12) throw new Error('kiểu AAC này chưa được hỗ trợ');
    return { type, freq, ch };
  }
  // thong tin track am thanh trong moov
  function audioTrack(b, moov) {
    let seen = '';
    for (const trak of boxes(b, moov.body, moov.end)) {
      if (trak.type !== 'trak') continue;
      const hdlr = find(b, trak.body, trak.end, ['mdia', 'hdlr']);
      if (!hdlr || cc(b, hdlr.body + 8) !== 'soun') continue;
      const tkhd = find(b, trak.body, trak.end, ['tkhd']), mdhd = find(b, trak.body, trak.end, ['mdia', 'mdhd']);
      const stbl = find(b, trak.body, trak.end, ['mdia', 'minf', 'stbl']);
      const stsd = find(b, stbl.body, stbl.end, ['stsd']);
      const entry = [...boxes(b, stsd.body + 8, stsd.end)][0];
      seen = entry.type;
      if (entry.type === 'enca') throw new Error('video có khoá bản quyền (DRM)');
      if (entry.type !== 'mp4a') continue;
      const ver = u16(b, entry.body + 8);
      const kids = entry.body + 28 + (ver === 1 ? 16 : ver === 2 ? 36 : 0);
      const esds = find(b, kids, entry.end, ['esds']) || find(b, kids, entry.end, ['wave', 'esds']);
      if (!esds) continue;
      let asc = null;
      for (let o = esds.body + 4; o < esds.end - 2;) {
        const tag = b[o++];
        let len = 0, c;
        do { c = b[o++]; len = (len << 7) | (c & 127); } while (c & 128);
        if (tag === 3) { const f = b[o + 2]; o += 3 + (f & 128 ? 2 : 0) + (f & 64 ? 1 + b[o + 3] : 0) + (f & 32 ? 2 : 0); }
        else if (tag === 4) { if (b[o] !== 0x40) throw new Error('âm thanh không phải AAC'); o += 13; }
        else if (tag === 5) { asc = parseAsc(b, o); break; } else o += len;
      }
      if (!asc) continue;
      return {
        id: u32(b, tkhd.body + (b[tkhd.body] ? 20 : 12)),
        scale: u32(b, mdhd.body + (b[mdhd.body] ? 20 : 12)), asc, stbl,
      };
    }
    throw new Error(seen ? `âm thanh kiểu ${seen} chưa được hỗ trợ` : 'không thấy track âm thanh');
  }
  // mot segment fMP4 -> {data: ADTS, t: giay bat dau | null, dur: giay}
  function fmp4ToAdts(b, track) {
    const out = [];
    let t = null, dur = 0;
    for (const moof of boxes(b, 0, b.length)) {
      if (moof.type !== 'moof') continue;
      for (const traf of boxes(b, moof.body, moof.end)) {
        if (traf.type !== 'traf') continue;
        const tfhd = find(b, traf.body, traf.end, ['tfhd']), tfdt = find(b, traf.body, traf.end, ['tfdt']);
        if (u32(b, tfhd.body + 4) !== track.id) continue;
        if (find(b, traf.body, traf.end, ['senc'])) throw new Error('video có khoá bản quyền (DRM)');
        if (t === null && tfdt) t = (b[tfdt.body] ? u64(b, tfdt.body + 4) : u32(b, tfdt.body + 4)) / track.scale;
        const fl = u32(b, tfhd.body) & 0xffffff;
        let o = tfhd.body + 8, size0 = track.size0 || 0, dur0 = track.dur0 || 0;
        const base = moof.at;
        if (fl & 1) o += 8;
        if (fl & 2) o += 4;
        if (fl & 8) { dur0 = u32(b, o); o += 4; }
        if (fl & 16) size0 = u32(b, o);
        let pos = base;
        for (const trun of boxes(b, traf.body, traf.end)) {
          if (trun.type !== 'trun') continue;
          const f = u32(b, trun.body) & 0xffffff, n = u32(b, trun.body + 4);
          let p = trun.body + 8;
          if (f & 1) { pos = base + (u32(b, p) | 0); p += 4; }
          if (f & 4) p += 4;
          for (let i = 0; i < n; i++) {
            let s = size0, d = dur0;
            if (f & 0x100) { d = u32(b, p); p += 4; }
            if (f & 0x200) { s = u32(b, p); p += 4; }
            if (f & 0x400) p += 4;
            if (f & 0x800) p += 4;
            out.push(adts(track.asc, s), b.subarray(pos, pos + s));
            pos += s; dur += d / track.scale;
          }
        }
      }
    }
    return { data: concat(out), t, dur };
  }
  // moov cua fMP4: track am thanh kem gia tri mac dinh trong trex
  function fmp4Track(b) {
    const moov = find(b, 0, b.length, ['moov']), info = audioTrack(b, moov);
    const mvex = find(b, moov.body, moov.end, ['mvex']);
    if (mvex) for (const x of boxes(b, mvex.body, mvex.end)) {
      if (x.type === 'trex' && u32(b, x.body + 4) === info.id) { info.dur0 = u32(b, x.body + 12); info.size0 = u32(b, x.body + 16); }
    }
    return info;
  }
  // mot segment MPEG-TS -> AAC (ADTS) hoac MP3
  function tsToAudio(b) {
    let pmt = -1, pid = -1, bad = 0;
    const out = [];
    let start = 0;
    while (start < 188 * 4 && !(b[start] === 0x47 && b[start + 188] === 0x47)) start++;
    for (let o = start; o + 188 <= b.length; o += 188) {
      if (b[o] !== 0x47) continue;
      const id = ((b[o + 1] & 31) << 8) | b[o + 2], first = b[o + 1] & 64, af = (b[o + 3] >> 4) & 3;
      let p = o + 4;
      if (af & 2) p += 1 + b[p];
      if (!(af & 1) || p >= o + 188) continue;
      if (id === 0 && first) {
        p += 1 + b[p];
        const end = p + 3 + (((b[p + 1] & 15) << 8) | b[p + 2]) - 4;
        for (let q = p + 8; q + 4 <= end; q += 4) if (u16(b, q)) { pmt = ((b[q + 2] & 31) << 8) | b[q + 3]; break; }
      } else if (id === pmt && first && pid < 0) {
        p += 1 + b[p];
        const end = p + 3 + (((b[p + 1] & 15) << 8) | b[p + 2]) - 4;
        for (let q = p + 12 + (((b[p + 10] & 15) << 8) | b[p + 11]); q + 5 <= end;) {
          const t = b[q];
          if (t === 0x0f || t === 3 || t === 4) { pid = ((b[q + 1] & 31) << 8) | b[q + 2]; break; }
          if (t === 0x81 || t === 0x87 || t === 0x11 || t === 0xcf) bad = t;
          q += 5 + (((b[q + 3] & 15) << 8) | b[q + 4]);
        }
      } else if (id === pid) {
        if (first && b[p] === 0 && b[p + 1] === 0 && b[p + 2] === 1) p += 9 + b[p + 8];
        if (p < o + 188) out.push(b.subarray(p, o + 188));
      }
    }
    if (pid < 0) throw new Error(bad ? 'kiểu âm thanh của luồng này chưa được hỗ trợ' : 'segment không có âm thanh');
    return concat(out);
  }
  function stripId3(b) {
    let o = 0;
    while (b[o] === 0x49 && b[o + 1] === 0x44 && b[o + 2] === 0x33) {
      o += 10 + ((b[o + 6] << 21) | (b[o + 7] << 14) | (b[o + 8] << 7) | b[o + 9]);
    }
    return b.subarray(o);
  }
  // giai ma ra mono 16 kHz, dai dung `dur` giay
  async function decode(b, dur) {
    const n = Math.max(1, Math.round(dur * RATE)), out = new Float32Array(n);
    if (!b.length) return out;
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new C(1, 1, RATE);
    const buf = await new Promise((ok, no) => {
      const p = ctx.decodeAudioData(b.slice().buffer, ok, (e) => no(e || new Error('không giải mã được âm thanh')));
      if (p && p.catch) p.catch(() => {});
    });
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c), m = Math.min(n, d.length);
      for (let i = 0; i < m; i++) out[i] += d[i] / buf.numberOfChannels;
    }
    return out;
  }

  // ---------------------------------------------------------------- nguon am thanh: next(t) -> {start, end, pcm} | null khi het
  async function mp4Source(url, whole) {
    const bytes = whole ? async (u, g) => whole.subarray(g[0], g[1]) : fetchBytes;
    let off = 0, moov = null;
    for (let i = 0; i < 50 && !moov; i++) {
      const h = await bytes(url, [off, off + 16]);
      if (h.length < 8) break;
      let size = u32(h, 0);
      if (size === 1) size = u64(h, 8);
      const type = cc(h, 4);
      if (i === 0 && type !== 'ftyp') throw new Error('không phải file MP4');
      if (type === 'moov') moov = await bytes(url, [off, off + size]);
      if (!size) break;
      off += size;
    }
    if (!moov) throw new Error('không đọc được file MP4');
    const tr = audioTrack(moov, find(moov, 0, moov.length, ['moov']));
    const at = (n) => find(moov, tr.stbl.body, tr.stbl.end, [n]);
    const stsz = at('stsz'), stsc = at('stsc'), stts = at('stts'), stco = at('stco'), co64 = at('co64');
    const N = u32(moov, stsz.body + 8), fix = u32(moov, stsz.body + 4);
    if (!N) throw new Error('MP4 phân mảnh chưa được hỗ trợ');
    const size = new Uint32Array(N), pos = new Float64Array(N), time = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) size[i] = fix || u32(moov, stsz.body + 12 + i * 4);
    let i = 0, t = 0;
    for (let k = 0, n = u32(moov, stts.body + 4); k < n; k++) {
      const c = u32(moov, stts.body + 8 + k * 8), d = u32(moov, stts.body + 12 + k * 8);
      for (let j = 0; j < c && i < N; j++) { time[i++] = t / tr.scale; t += d; }
    }
    time[N] = t / tr.scale;
    const co = stco || co64, chunks = u32(moov, co.body + 4), runs = u32(moov, stsc.body + 4);
    i = 0;
    for (let c = 0, r = 0; c < chunks && i < N; c++) {
      while (r + 1 < runs && u32(moov, stsc.body + 8 + (r + 1) * 12) <= c + 1) r++;
      let p = stco ? u32(moov, co.body + 8 + c * 4) : u64(moov, co.body + 8 + c * 8);
      for (let k = u32(moov, stsc.body + 12 + r * 12); k > 0 && i < N; k--) { pos[i] = p; p += size[i++]; }
    }
    const index = (s) => { let a = 0, b = N; while (a < b) { const m = (a + b) >> 1; if (time[m + 1] <= s + 1e-6) a = m + 1; else b = m; } return a; };
    return {
      name: 'MP4',
      async next(from) {
        const a = index(from);
        if (a >= N) return null;
        const z = Math.min(N, Math.max(a + 1, index(from + MP4_STEP)));
        const spans = [];
        for (let k = a; k < z; k++) {
          const s = spans[spans.length - 1];
          if (s && pos[k] >= s.a && pos[k] - s.b < 65536) s.b = Math.max(s.b, pos[k] + size[k]);
          else spans.push({ a: pos[k], b: pos[k] + size[k] });
        }
        for (let k = 0; k < spans.length; k += 4) {
          await Promise.all(spans.slice(k, k + 4).map(async (s) => { s.data = await bytes(url, [s.a, s.b]); }));
        }
        const parts = [];
        for (let k = a, s = 0; k < z; k++) {
          while (!(pos[k] >= spans[s].a && pos[k] + size[k] <= spans[s].b)) s++;
          parts.push(adts(tr.asc, size[k]), spans[s].data.subarray(pos[k] - spans[s].a, pos[k] - spans[s].a + size[k]));
        }
        return { start: time[a], end: time[z], pcm: await decode(concat(parts), time[z] - time[a]) };
      },
    };
  }

  function attrs(s) {
    const o = {};
    for (const m of s.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)) o[m[1]] = m[2].replace(/^"|"$/g, '');
    return o;
  }
  async function playlist(url, depth, given) {
    const text = given || (await get(url, 'text')).body;
    if (!/^\s*#EXTM3U/.test(text)) throw new Error('không phải playlist HLS');
    const lines = text.split(/\r?\n/).map((l) => l.trim());
    if (/#EXT-X-STREAM-INF/.test(text)) {
      if (depth > 2) throw new Error('playlist HLS lồng nhau');
      const vars = [], audio = [];
      lines.forEach((l, i) => {
        if (l.startsWith('#EXT-X-STREAM-INF:')) {
          const u = lines.slice(i + 1).find((x) => x && !x.startsWith('#'));
          if (u) vars.push({ ...attrs(l), u });
        } else if (l.startsWith('#EXT-X-MEDIA:')) {
          const a = attrs(l);
          if (a.TYPE === 'AUDIO' && a.URI) audio.push(a);
        }
      });
      vars.sort((a, b) => a.BANDWIDTH - b.BANDWIDTH);
      const pick = vars.find((v) => !v.CODECS || /mp4a/.test(v.CODECS)) || vars[0];
      const group = audio.filter((a) => a['GROUP-ID'] === pick.AUDIO);
      const au = group.find((a) => a.DEFAULT === 'YES') || group[0];
      return playlist(new URL(au ? au.URI : pick.u, url).href, (depth || 0) + 1);
    }
    const segs = [];
    let t = 0, seq = 0, key = null, map = null, dur = 0, range = null, last = 0;
    for (const l of lines) {
      if (l.startsWith('#EXT-X-MEDIA-SEQUENCE:')) seq = parseInt(l.slice(22), 10);
      else if (l.startsWith('#EXTINF:')) dur = parseFloat(l.slice(8));
      else if (l.startsWith('#EXT-X-BYTERANGE:')) range = l.slice(17);
      else if (l.startsWith('#EXT-X-KEY:')) {
        const a = attrs(l.slice(11));
        if (a.METHOD === 'NONE') key = null;
        else if (a.METHOD === 'AES-128') key = { url: new URL(a.URI, url).href, iv: a.IV };
        else throw new Error('video có khoá bản quyền (DRM)');
      } else if (l.startsWith('#EXT-X-MAP:')) {
        const a = attrs(l.slice(11));
        let r = null;
        if (a.BYTERANGE) { const [n, o] = a.BYTERANGE.split('@').map(Number); r = [o || 0, (o || 0) + n]; }
        map = { url: new URL(a.URI, url).href, range: r };
      } else if (l && !l.startsWith('#')) {
        let r = null;
        if (range) { const [n, o] = range.split('@').map(Number); const a = isNaN(o) || o === undefined ? last : o; r = [a, a + n]; last = a + n; }
        segs.push({ url: new URL(l, url).href, start: t, end: t + dur, key, map, range: r, seq: seq++ });
        t += dur; range = null;
      }
    }
    return { segs, dur: t, live: !/#EXT-X-ENDLIST/.test(text) };
  }
  function hlsSource(pl) {
    const keys = new Map(), maps = new Map();
    const once = (m, k, f) => { if (!m.has(k)) m.set(k, f().catch((e) => { m.delete(k); throw e; })); return m.get(k); };
    return {
      name: 'HLS',
      async next(from) {
        const s = pl.segs.find((g) => g.end > from + 0.01);
        if (!s) return null;
        let b = await fetchBytes(s.url, s.range);
        if (s.key) {
          if (!crypto.subtle) throw new Error('trang http không giải mã được luồng này');
          const k = await once(keys, s.key.url, async () => crypto.subtle.importKey('raw', await fetchBytes(s.key.url), 'AES-CBC', false, ['decrypt']));
          const iv = new Uint8Array(16);
          if (s.key.iv) { const h = s.key.iv.replace(/^0x/i, '').padStart(32, '0'); for (let i = 0; i < 16; i++) iv[i] = parseInt(h.substr(i * 2, 2), 16); }
          else new DataView(iv.buffer).setUint32(12, s.seq);
          b = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, k, b));
        }
        let a;
        if (s.map) {
          const tr = await once(maps, s.map.url + '|' + (s.map.range || ''), async () => {
            return fmp4Track(await fetchBytes(s.map.url, s.map.range));
          });
          a = fmp4ToAdts(b, tr).data;
        } else a = b[0] === 0x47 && b[188] === 0x47 ? tsToAudio(b) : stripId3(b);
        return { start: s.start, end: s.end, pcm: await decode(a, s.end - s.start) };
      },
    };
  }
  // ---------------------------------------------------------------- moc vao trinh phat cua trang
  // iOS tra ve toan im lang khi "nghe" the video, nen ta chep du lieu am thanh luc trang nap no vao MediaSource.
  // Ham nay chay trong the gioi JavaScript cua trang (duoc chen bang the <script>), noi chuyen voi script qua MessagePort.
  const KEY = 'dich-video-hook';
  function pageHook(KEY) {
    const recs = [], byMs = new WeakMap(), bySb = new WeakMap(), blobs = new Map();
    const CAP = 48 * 1048576;
    const recOf = (ms) => {
      let r = byMs.get(ms);
      if (!r) {
        r = { ms: ms && typeof WeakRef === 'function' ? new WeakRef(ms) : null, url: '', audio: [], size: 0, late: false, why: '' };
        byMs.set(ms, r); recs.push(r);
        if (recs.length > 6) recs.shift();
      }
      return r;
    };
    const hasAudio = (mime) => /^audio\//i.test(mime) || !/codecs/i.test(mime) || /mp4a|opus|vorbis|ac-3|ec-3|flac/i.test(mime);
    const add = (r, c) => {
      const a = r.audio;
      let i = a.length;
      while (i && a[i - 1].t > c.t - 0.02) i--;
      if (a[i] && Math.abs(a[i].t - c.t) < 0.02) { r.size -= a[i].data.length; a[i] = c; } else a.splice(i, 0, c);
      r.size += c.data.length;
      while (r.size > CAP && a.length > 1) r.size -= (c === a[0] ? a.pop() : a.shift()).data.length;
    };
    const reset = (st) => { st.parts = []; st.have = 0; st.need = 0; };
    // trang co the nap tung mau nho, nen gom lai den khi du mot cap moof + mdat
    const feed = (st, u, off) => {
      if (!st.on) return;
      if (/webm/i.test(st.mime)) { st.rec.why = 'âm thanh WebM/Opus chưa được hỗ trợ'; return; }
      if (!/mp4/i.test(st.mime)) { st.rec.why = 'âm thanh ' + st.mime + ' chưa được hỗ trợ'; return; }
      st.parts.push(u.slice()); st.have += u.length;
      if (st.have < Math.max(8, st.need)) return;
      const b = st.parts.length === 1 ? st.parts[0] : concat(st.parts);
      let o = 0, moof = -1;
      reset(st);
      while (o + 8 <= b.length) {
        const type = cc(b, o + 4);
        if (!/^[A-Za-z0-9 ]{4}$/.test(type)) return;   // lac nhip: bo, cho lan nap sau
        let size = u32(b, o);
        if (size === 1) { if (o + 16 > b.length) break; size = u64(b, o + 8); }
        if (size === 0) size = b.length - o;
        if (size < 8) return;
        if (o + size > b.length) { st.need = o + size - (moof >= 0 ? moof : o); break; }
        if (type === 'moov') {
          st.track = null;
          try { st.track = fmp4Track(b.subarray(o, o + size)); st.rec.why = ''; } catch (e) { if (!st.rec.audio.length) st.rec.why = e.message; }
          st.seen = true;
        } else if (type === 'moof') moof = o;
        else if (type === 'mdat' && moof >= 0) {
          if (st.track) {
            try {
              const c = fmp4ToAdts(b.subarray(moof, o + size), st.track);
              if (c.data.length && c.t !== null) add(st.rec, { t: c.t + off, dur: c.dur, data: c.data, kind: JSON.stringify(st.track.asc) });
            } catch (e) { st.rec.why = e.message; }
          } else if (!st.seen) st.rec.late = true;
          moof = -1;
        }
        o += size;
      }
      const from = moof >= 0 ? moof : o;
      if (from < b.length) { st.parts = [b.slice(from)]; st.have = b.length - from; }
    };
    const patch = (proto, name, make) => {
      const old = proto && proto[name];
      if (typeof old !== 'function') return;
      const f = make(old);
      try { Object.defineProperty(proto, name, { value: f, writable: true, configurable: true, enumerable: true }); } catch (e) { proto[name] = f; }
    };
    const state = (sb, rec, mime) => {
      const st = { rec, mime, on: hasAudio(mime), track: null, seen: false };
      reset(st); bySb.set(sb, st); rec.mimes = (rec.mimes || []).concat(mime.replace(/;\s*codecs=/, ' ')).slice(-4);
      return st;
    };
    const kinds = ['MediaSource', 'ManagedMediaSource', 'WebKitMediaSource'].map((n) => window[n]).filter(Boolean);
    // iPhone chi de lo ManagedMediaSource; addSourceBuffer / appendBuffer nam o lop cha bi an, nen phai do nguoc len
    const done = new Set();
    const patchOwner = (proto, name, make) => {
      while (proto && !Object.prototype.hasOwnProperty.call(proto, name)) proto = Object.getPrototypeOf(proto);
      if (!proto || done.has(proto[name])) return;
      patch(proto, name, make);
      done.add(proto[name]);
    };
    const patchBuffer = (proto) => {
      patchOwner(proto, 'appendBuffer', (old) => function appendBuffer(data) {
        try {
          let st = bySb.get(this);
          if (!st) { st = state(this, recOf(this), 'video/mp4'); st.rec.late = true; }
          feed(st, ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data), this.timestampOffset || 0);
        } catch (e) { /* khong bao gio lam hong trinh phat */ }
        return old.apply(this, arguments);
      });
      patchOwner(proto, 'abort', (old) => function abort() { const st = bySb.get(this); if (st) reset(st); return old.apply(this, arguments); });
      patchOwner(proto, 'changeType', (old) => function changeType(m) {
        const st = bySb.get(this);
        if (st) { reset(st); st.mime = String(m); st.on = hasAudio(st.mime); st.track = null; }
        return old.apply(this, arguments);
      });
    };
    for (const n of ['SourceBuffer', 'ManagedSourceBuffer']) if (window[n]) patchBuffer(window[n].prototype);
    for (const K of kinds) {
      patchOwner(K.prototype, 'addSourceBuffer', (old) => function addSourceBuffer(mime) {
        const sb = old.apply(this, arguments);
        try { state(sb, recOf(this), String(mime)); patchBuffer(Object.getPrototypeOf(sb)); } catch (e) { /* bo qua */ }
        return sb;
      });
      // giu trinh phat o trang chinh, vi khong moc duoc vao Worker
      try { if (K.canConstructInDedicatedWorker) Object.defineProperty(K, 'canConstructInDedicatedWorker', { value: false, configurable: true }); } catch (e) { /* bo qua */ }
    }
    patch(URL, 'createObjectURL', (old) => function createObjectURL(o) {
      const url = old.apply(this, arguments);
      try {
        if (kinds.some((K) => o instanceof K)) recOf(o).url = url;
        else if (o instanceof Blob && o.size < 4e6 && /mpegurl|^$|text/i.test(o.type)) {
          blobs.set(url, o);
          if (blobs.size > 10) blobs.delete(blobs.keys().next().value);
        }
      } catch (e) { /* bo qua */ }
      return url;
    });
    // YouTube: chon AAC thay vi Opus, vi script chi doc duoc AAC
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname)) {
      const no = (t) => /opus|vorbis|ac-3|ec-3|audio\/webm/i.test(String(t));
      for (const K of kinds) patch(K, 'isTypeSupported', (old) => function isTypeSupported(t) { return no(t) ? false : old.apply(this, arguments); });
      if (window.MediaCapabilities) {
        patch(MediaCapabilities.prototype, 'decodingInfo', (old) => function decodingInfo(c) {
          return old.apply(this, arguments).then((i) => (c && c.audio && no(c.audio.contentType)
            ? { supported: false, smooth: false, powerEfficient: false, configuration: c } : i));
        });
      }
    }
    const pick = (src) => {
      const byUrl = src && recs.find((r) => r.url === src);
      if (byUrl) return byUrl;
      const live = [...document.querySelectorAll('video')].map((v) => v.srcObject).filter(Boolean);
      const byObj = recs.filter((r) => r.ms && live.includes(r.ms.deref())).pop();
      return byObj || (src && blobs.has(src) ? null : [...recs].reverse().find((r) => r.audio.length) || [...recs].reverse().find((r) => r.why || r.late)) || null;
    };
    const ask = {
      status({ src }) {
        const r = pick(src);
        // ma chan doan ngan de nguoi dung chup lai khi loi
        const info = kinds.map((K) => K.name.replace(/[a-z]/g, '')).join('+') + ' ' +
          recs.map((q) => `${q.url && q.url === src ? '*' : ''}${(q.mimes || []).join(',')}:${q.audio.length}${q.late ? 'L' : ''}`).join(' | ');
        return r ? { found: true, n: r.audio.length, late: r.late, why: r.why, info } : { found: false, info };
      },
      // YouTube: yeu cau trinh phat nap lai chinh video nay tai cho dang xem, de bat duoc am thanh tu dau
      revive() {
        const p = document.getElementById('movie_player');
        if (!p || typeof p.loadVideoById !== 'function' || typeof p.getVideoData !== 'function') return false;
        const id = (p.getVideoData() || {}).video_id, last = pageHook.last || {};
        if (!id || (last.id === id && Date.now() - last.at < 60000)) return false;
        pageHook.last = { id, at: Date.now() };
        p.loadVideoById({ videoId: id, startSeconds: Math.max(0, (p.getCurrentTime && p.getCurrentTime()) || 0) });
        return true;
      },
      get({ src, from }) {
        const r = pick(src), a = r ? r.audio : [];
        let i = a.findIndex((c) => c.t + c.dur > from + 0.05);
        if (i < 0 || a[i].t > from + 1.5) return null;
        const first = a[i], parts = [];
        let end = first.t;
        for (; i < a.length && Math.abs(a[i].t - end) < 0.1 && a[i].kind === first.kind && end - first.t < 8; i++) { parts.push(a[i].data); end = a[i].t + a[i].dur; }
        return { start: first.t, end, data: concat(parts) };
      },
      async blob({ src }) { const b = blobs.get(src); return b ? b.text() : null; },
    };
    window.addEventListener('message', (e) => {
      if (!e.data || e.data.type !== KEY || !e.ports[0]) return;
      e.stopImmediatePropagation();
      const port = e.ports[0];
      port.onmessage = async (m) => {
        let v = null;
        try { v = await ask[m.data.cmd](m.data); } catch (err) { /* tra null */ }
        port.postMessage({ id: m.data.id, v });
      };
    }, true);
    window.addEventListener(KEY, (e) => e.preventDefault());
    // Trang goi toan man hinh cho the video: hoi script truoc, script nhan thi khong mo trinh phat cua iPhone nua
    const taken = (v, what) => !v.dispatchEvent(new CustomEvent(KEY + ':' + what, { bubbles: true, composed: true, cancelable: true }));
    if (window.HTMLVideoElement) {
      const V = HTMLVideoElement.prototype;
      for (const n of ['webkitEnterFullscreen', 'webkitEnterFullScreen']) patchOwner(V, n, (old) => function () { if (!taken(this, 'full')) return old.apply(this, arguments); });
      for (const n of ['webkitExitFullscreen', 'webkitExitFullScreen']) patchOwner(V, n, (old) => function () { if (!taken(this, 'exit')) return old.apply(this, arguments); });
      patchOwner(V, 'webkitSetPresentationMode', (old) => function (m) { if (m !== 'fullscreen' || !taken(this, 'full')) return old.apply(this, arguments); });
      for (const n of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) {
        patchOwner(Element.prototype, n, (old) => function () { if (this instanceof HTMLVideoElement && taken(this, 'full')) return Promise.resolve(); return old.apply(this, arguments); });
      }
    }
  }
  const hooked = () => !window.dispatchEvent(new CustomEvent(KEY, { cancelable: true }));
  function injectHook() {
    if (hooked()) return true;
    const parent = document.head || document.documentElement;
    if (!parent) return false;
    const arrows = { u32, u16, u64, cc };
    const code = '(() => {' + Object.keys(arrows).map((k) => `const ${k} = ${arrows[k]};`).join('\n') +
      [concat, boxes, find, adts, parseAsc, audioTrack, fmp4ToAdts, fmp4Track, pageHook].join('\n') + `\npageHook(${JSON.stringify(KEY)});})();`;
    const tag = document.createElement('script');
    const mate = document.querySelector('script[nonce]');
    if (mate) tag.nonce = mate.nonce || mate.getAttribute('nonce');
    let text = code;
    try { if (window.trustedTypes) text = trustedTypes.createPolicy('dich-video', { createScript: (x) => x }).createScript(code); } catch (e) { /* thu chuoi thuong */ }
    try { tag.textContent = text; parent.appendChild(tag); } catch (e) { /* trang chan */ }
    tag.remove();
    return hooked();
  }
  let port = null, askId = 0;
  const waiting = new Map();
  function askHook(cmd, data) {
    if (!hooked()) return Promise.resolve(null);
    if (!port) {
      const ch = new MessageChannel();
      port = ch.port1;
      port.onmessage = (e) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); if (f) f(e.data.v); };
      window.postMessage({ type: KEY }, '*', [ch.port2]);
    }
    return new Promise((ok) => {
      const id = ++askId;
      waiting.set(id, ok);
      setTimeout(() => { if (waiting.delete(id)) ok(null); }, 4000);
      port.postMessage({ id, cmd, ...data });
    });
  }
  async function mseSource(video) {
    const src = video.currentSrc || '';
    let st = null;
    for (let i = 0; i < 12; i++) {
      st = await askHook('status', { src });
      if (!st || !st.found || st.n || st.why) break;
      await sleep(500);
    }
    const code = st && st.info ? ` [${st.info}]` : '';
    if (!st || !st.found || !st.n) {
      if (!(st && st.why) && await askHook('revive', {})) { const e = new Error('nạp lại'); e.revived = true; throw e; }
      if (!st || !st.found) { mseSource.info = code; return null; }
      throw new Error((st.why || 'script vào trang hơi muộn. Hãy tải lại trang, bấm phát rồi thử lại') + code);
    }
    return {
      name: 'Trình phát',
      async next(from) {
        if (video.duration && from >= video.duration - 0.6) return null;
        const c = await askHook('get', { src, from });
        if (!c) return { wait: true };
        return { start: c.start, end: c.end, pcm: await decode(c.data, c.end - c.start) };
      },
    };
  }

  async function findSource(video) {
    const src = video.currentSrc || video.src;
    const isHls = (u) => /\.m3u8(\W|$)|mpegurl/i.test(u);
    const errs = [];
    if (/^https?:/.test(src)) {
      if (!isHls(src)) {
        try { return await mp4Source(src); } catch (e) {
          errs.push(e.message);
          // chi doc nhu playlist khi dung la playlist, khong thi se tai ca file video ve vo ich
          if (e.final || !/^\s*#EXT/.test(new TextDecoder().decode(await fetchBytes(src, [0, 16]).catch(() => new Uint8Array(0))))) throw e;
        }
      }
      try {
        const pl = await playlist(src);
        if (pl.live) throw new Error('chưa hỗ trợ phát trực tiếp (live)');
        return hlsSource(pl);
      } catch (e) { if (isHls(src)) errs.push(e.message); }
      throw new Error(errs[0]);
    }
    // blob: hoac srcObject. 1) am thanh trang da nap vao trinh phat
    try { const m = await mseSource(video); if (m) return m; } catch (e) { if (e.revived) throw e; errs.push(e.message); }
    // 2) blob la chinh file MP4 hoac playlist HLS
    if (/^blob:/.test(src)) {
      try {
        let u = null;
        const text = await askHook('blob', { src });
        if (!text) u = new Uint8Array(await (await fetch(src)).arrayBuffer());
        const list = text || (u[0] === 35 ? new TextDecoder().decode(u) : '');
        if (/^\s*#EXTM3U/.test(list)) {
          const pl = await playlist(location.href, 0, list);
          if (!pl.live) return hlsSource(pl);
          errs.push('chưa hỗ trợ phát trực tiếp (live)');
        } else if (u) return await mp4Source(src, u);
      } catch (e) { /* khong phai blob doc duoc */ }
    }
    // 3) playlist trang da tai, chon cai co do dai khop voi video
    const urls = [...new Set(performance.getEntriesByType('resource').map((e) => e.name).filter(isHls))].reverse().slice(0, 8);
    for (const u of urls) {
      try {
        const pl = await playlist(u);
        if (!pl.live && Math.abs(pl.dur - video.duration) < Math.max(3, video.duration * 0.02)) return hlsSource(pl);
      } catch (e) { errs.push(e.message); }
    }
    throw new Error(errs[0] || (hooked() ? 'chưa bắt được âm thanh. Hãy tải lại trang, bấm phát rồi thử lại' + (mseSource.info || '') : 'trang này chặn script nên không lấy được âm thanh'));
  }

  // ---------------------------------------------------------------- dich
  async function googleTranslate(lines, sl, tl) {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=' + encodeURIComponent(sl) +
      '&tl=' + encodeURIComponent(tl) + '&q=' + encodeURIComponent(lines.join('\n'));
    let r;
    try { r = (await get(url, 'text')).body; } catch (e) { await sleep(1500); r = (await get(url, 'text')).body; }
    return (JSON.parse(r)[0] || []).map((s) => s[0] || '').join('').split('\n').map((s) => s.trim());
  }
  async function viaGoogle(lines, sl, tl) {
    const out = await googleTranslate(lines, sl, tl);
    if (out.length === lines.length) return out;
    const one = [];
    for (const l of lines) one.push((await googleTranslate([l], sl, tl)).join(' '));
    return one;
  }

  // ---------------------------------------------------------------- dich ngay tren may
  // Mo hinh cua Firefox Translations, chay bang offline/lite (lite.c). Ton khoang 40 MB bo nho.
  // Duong dan ghim theo ma commit nen khong bao gio doi noi dung.
  const OFFLINE_REPO = 'https://raw.githubusercontent.com/giapducthang/translate-iphone/';
  const LITE_BASE = OFFLINE_REPO + '0701ae38dfb7db2817b704de6252e020c94e85ae/offline/lite/';
  const OFFLINE_BASE = OFFLINE_REPO + '9f9f492cea5945e4dee846d1528830a918981d06/offline/';
  const OFFLINE_PAIRS = { 'en>vi': { dir: 'en-vi/' } };
  const offlinePair = (sl, tl) => OFFLINE_PAIRS[baseLang(sl) + '>' + baseLang(tl)];
  // Tach tu kieu SentencePiece (unigram), doc truc tiep file vocab.spm
  function readVocab(b) {
    const utf = new TextDecoder(), pieces = [], info = {};
    let o = 0;
    const num = () => { let v = 0, m = 1, c; do { c = b[o++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
    const each = (end, f) => {
      while (o < end) {
        const t = num(), k = t & 7;
        let v;
        if (k === 0) v = num(); else if (k === 5) { v = new DataView(b.buffer, b.byteOffset + o, 4).getFloat32(0, true); o += 4; } else if (k === 1) o += 8; else { const n = num(); v = [o, o + n]; o += n; }
        f(Math.floor(t / 8), v);
      }
    };
    const sub = (r, f) => { const back = o; o = r[0]; each(r[1], f); o = back; };
    each(b.length, (f, v) => {
      if (f === 1) { const p = { s: '', score: 0, type: 1 }; sub(v, (g, w) => { if (g === 1) p.s = utf.decode(b.subarray(w[0], w[1])); else if (g === 2) p.score = w; else if (g === 3) p.type = w; }); pieces.push(p); }
      if (f === 2) sub(v, (g, w) => { if (g === 3) info.model = w; });
      if (f === 3) sub(v, (g, w) => { if (g === 3) info.prefix = w; if (g === 4) info.squeeze = w; if (g === 5) info.escape = w; });
    });
    return { pieces, info };
  }
  function tokenizer(bytes) {
    const { pieces, info } = readVocab(bytes), ids = new Map(), byte = new Map(), utf = new TextEncoder();
    let longest = 1, low = 0;
    // type 6: tung byte UTF-8, dung cho ky tu hiem khong co trong tu dien (vi du chu U hoi hoa)
    pieces.forEach((p, i) => { if (p.type === 6) { p.byte = parseInt(p.s.slice(3, 5), 16); byte.set(p.byte, i); } });
    pieces.forEach((p, i) => { if (p.type === 1 || p.type === 4) { ids.set(p.s, i); longest = Math.max(longest, p.s.length); low = Math.min(low, p.score); } });
    return {
      info, pieces,
      encode(text) {
        const s = '\u2581' + text.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\ufeff\s]+/g, ' ').trim().replace(/ /g, '\u2581');
        const n = s.length, best = new Float64Array(n + 1).fill(-Infinity), from = new Int32Array(n + 1), id = new Int32Array(n + 1);
        best[0] = 0;
        for (let i = 0; i < n; i++) {
          if (best[i] === -Infinity) continue;
          const one = s.codePointAt(i) > 0xffff ? 2 : 1;
          let hit = false;
          for (let k = 1; k <= longest && i + k <= n; k++) {
            const w = ids.get(s.substr(i, k));
            if (w === undefined) continue;
            if (k === one) hit = true;
            const v = best[i] + pieces[w].score;
            if (v > best[i + k]) { best[i + k] = v; from[i + k] = i; id[i + k] = w; }
          }
          if (!hit) { const v = best[i] + low - 10; if (v > best[i + one]) { best[i + one] = v; from[i + one] = i; id[i + one] = 1; } }
        }
        const out = [];
        for (let i = n; i > 0; i = from[i]) {
          if (id[i] !== 1) out.push(id[i]);
          else if (byte.size) for (const b of [...utf.encode(s.slice(from[i], i))].reverse()) out.push(byte.get(b));
          else if (out[out.length - 1] !== 1) out.push(1);
        }
        return out.reverse();
      },
      decode(list) {
        let text = '', raw = [];
        const flush = () => { if (raw.length) text += new TextDecoder().decode(new Uint8Array(raw)); raw = []; };
        for (const i of list) {
          const p = pieces[i];
          if (!p || p.type === 3) continue;
          if (p.type === 6) raw.push(p.byte); else { flush(); text += p.s; }
        }
        flush();
        return text.replace(/\u2581/g, ' ').trim();
      },
    };
  }
  // chay trong Worker, hoac ngay trong khung neu trang cam Worker
  function offlineMain(port) {
    const gunzip = gzipKit(), MAX = 256;   // so token toi da moi lan, giong MAXT trong lite.c
    let x, tk, io;
    const run = (ids) => {
      new Uint32Array(x.memory.buffer, io, ids.length).set(ids);
      const n = x.translate(io, ids.length, io + MAX * 4, Math.min(MAX, ids.length * 2 + 8));
      return tk.decode([...new Uint32Array(x.memory.buffer, io + MAX * 4, n)]);
    };
    // cau qua dai: chia theo dau cau, con dai nua thi cat theo so token
    const line = (text) => {
      const ids = tk.encode(text);
      if (!text.trim()) return '';
      if (ids.length <= 110) return run([...ids, 0]);
      const parts = text.match(/[^.?!;]+[.?!;]+["')\]]*\s*|[^.?!;]+$/g) || [text];
      if (parts.length > 1) return parts.map(line).filter(Boolean).join(' ');
      const out = [];
      for (let i = 0; i < ids.length; i += 100) out.push(run([...ids.slice(i, i + 100), 0]));
      return out.join(' ');
    };
    port.on(async (d) => {
      try {
        if (d.type === 'init') {
          x = new WebAssembly.Instance(new WebAssembly.Module(d.wasm)).exports;
          // giai nen thang vao bo nho cua bo chay, khong tao ban sao
          const load = (raw) => { let p = 0; gunzip(raw, (n) => { p = x.alloc(n); if (!p) throw new Error('không đủ bộ nhớ'); return new Uint8Array(x.memory.buffer, p, n); }); if (!p) throw new Error('file mô hình không đúng định dạng'); return p; };
          const model = load(d.model), lex = load(d.lex);
          tk = tokenizer(gunzip(d.vocab));
          const dim = 384, half = dim / 2, pos = x.alloc(MAX * dim * 4), t = new Float32Array(x.memory.buffer, pos, MAX * dim), step = Math.log(10000) / (half - 1);
          for (let p = 0; p < MAX; p++) for (let i = 0; i < half; i++) { const v = p * Math.exp(-i * step); t[p * dim + i] = Math.sin(v); t[p * dim + half + i] = Math.cos(v); }
          const bad = x.setup(model, lex, pos, 8);
          if (bad) throw new Error('không đọc được mô hình dịch (' + bad + ')');
          io = x.alloc(MAX * 8);
          port.post({ type: 'ready' });
        } else if (d.type === 'lines') {
          const out = [];
          for (const text of d.lines) { out.push(line(text)); await new Promise((ok) => setTimeout(ok, 0)); }   // nhuong cho trang neu chay chung luong
          port.post({ type: 'done', id: d.id, out });
        }
      } catch (e) { port.post({ type: 'error', id: d.id, text: String((e && e.message) || e) }); }
    });
    let wasm = false;
    try { wasm = !!new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch (e) { /* bi cam */ }
    port.post({ type: 'hello', wasm });
  }
  const CRASH = 'dich-video-tren-may';   // con dau nay khi mo lai trang nghia la trang bi iPhone tai lai giua chung
  const offline = {
    note: '', box: null, loading: null, idle: 0,
    // tra ve ham dich (lines) => Promise<lines>
    get() {
      clearTimeout(this.idle);
      if (this.box) return Promise.resolve(this.box);
      if (!this.loading) this.loading = this.load().then((b) => { this.box = b; this.loading = null; this.note = ''; return b; }, (e) => { this.loading = null; this.note = ''; throw e; });
      return this.loading;
    },
    async load() {
      const dir = OFFLINE_PAIRS['en>vi'].dir, mb = (n) => (n / 1048576).toFixed(0);
      this.note = 'đang chuẩn bị bộ dịch trên máy';
      const [wasm, lex, vocab] = await Promise.all([asset('lite.wasm', null, LITE_BASE), asset(dir + 'lex.bin.gz', null, OFFLINE_BASE), asset(dir + 'vocab.spm.gz', null, OFFLINE_BASE)]);
      let model = await asset(dir + 'model.bin.gz', (n, t) => { this.note = `tải bộ dịch trên máy: ${mb(n)}${t ? '/' + mb(t) : ''} MB (chỉ lần đầu)`; }, OFFLINE_BASE);
      this.note = 'đang nạp bộ dịch trên máy';
      try { sessionStorage.setItem(CRASH, '1'); } catch (e) { /* bo qua */ }
      const open = (make) => new Promise((ok, no) => {
        const jobs = new Map();
        let n = 0, up = false;
        const t = setTimeout(() => no(new Error('bộ dịch trên máy khởi động quá lâu')), 60000);
        const link = make((d) => {
          if (d.type === 'hello') {
            // Worker co the bi trang cam bien dich WebAssembly: biet truoc khi giao du lieu, vi giao xong la mat ban goc (do ton RAM)
            if (!d.wasm) { clearTimeout(t); link.stop(); no(new Error('trang cấm WebAssembly')); } else { link.send({ type: 'init', wasm, model, lex, vocab }); model = null; }
          } else if (d.type === 'ready') {
            up = true; clearTimeout(t);
            ok({
              stop: link.stop,
              run: (lines) => new Promise((good, bad) => { jobs.set(++n, [good, bad]); link.send({ type: 'lines', id: n, lines }); }),
            });
          } else if (d.type === 'done') { jobs.get(d.id)[0](d.out); jobs.delete(d.id); } else if (d.type === 'error') {
            if (!up) { clearTimeout(t); link.stop(); no(new Error(d.text)); } else for (const [k, j] of jobs) { j[1](new Error(d.text)); jobs.delete(k); }
          }
        });
      });
      const body = [gzipKit, readVocab, tokenizer, offlineMain].join('\n') + '\n';
      try {
        return await open((on) => {
          const url = URL.createObjectURL(new Blob([body + 'offlineMain({ post: (m) => postMessage(m), on: (f) => { onmessage = (e) => f(e.data); } });'], { type: 'text/javascript' }));
          const w = new Worker(url);
          w.onmessage = (e) => on(e.data);
          w.onerror = (e) => { if (e.preventDefault) e.preventDefault(); on({ type: 'error', text: e.message || 'trang cấm Worker' }); };
          return { send: (m) => w.postMessage(m, m.type === 'init' ? [m.wasm, m.model, m.lex, m.vocab] : []), stop: () => w.terminate() };
        });
      } catch (e) {
        return open((on) => {
          let handler = null, dead = false;
          const port = { post: (m) => { if (!dead) setTimeout(() => dead || on(m), 0); }, on: (f) => { handler = f; } };
          new Function('port', body + 'offlineMain(port);')(port);
          return { send: (m) => setTimeout(() => dead || handler(m), 0), stop: () => { dead = true; handler = () => {}; } };
        });
      }
    },
    release(ms) {   // ngung dich mot luc thi tra lai bo nho
      clearTimeout(this.idle);
      this.idle = setTimeout(() => { if (this.box) this.box.stop(); this.box = null; offline.calm(); }, ms);
    },
    calm() { try { sessionStorage.removeItem(CRASH); } catch (e) { /* bo qua */ } },
    crashed() { try { return !!sessionStorage.getItem(CRASH); } catch (e) { return false; } },
  };
  const ranOut = offline.crashed();
  offline.calm();
  window.addEventListener('pagehide', () => offline.calm());

  let blockedUntil = 0;   // Google vua tu choi: tam dung goi, dung bo dich tren may
  async function translate(lines, sl, tl) {
    if (baseLang(sl) === baseLang(tl) && !/^zh/.test(tl)) { translate.by = ''; return lines; }
    const local = async () => { const out = await (await offline.get()).run(lines); translate.by = 'dịch trên máy'; return out; }, can = offlinePair(sl === 'auto' ? cfg.src : sl, tl);
    if (cfg.via === 'device' && can) return local();   // cap ngon ngu chua co tren may thi dung Google
    if (cfg.via === 'auto' && can && Date.now() < blockedUntil) return local();
    try { const out = await viaGoogle(lines, sl, tl); translate.by = 'dịch bằng Google'; return out; } catch (e) {
      if (cfg.via !== 'auto' || !can) throw e;
      blockedUntil = Date.now() + 5 * 60000;
      return local();
    }
  }

  // ---------------------------------------------------------------- tu -> cau phu de
  const joinWords = (ws) => ws.map((w, i) => (i && !w.join ? ' ' : '') + w.text).join('').replace(/\s+/g, ' ').trim();
  function toLines(words) {
    const out = [];
    let cur = [];
    const flush = () => { const text = joinWords(cur); if (text) out.push({ text, start: cur[0].start, end: cur[cur.length - 1].end, words: cur.map((w) => ({ n: w.text.length, start: w.start, end: w.end })) }); cur = []; };
    for (const w of words) {
      if (!String(w.text).trim()) continue;
      if (cur.length && w.start - cur[cur.length - 1].end > 1.5) flush();
      cur.push(w);
      const len = joinWords(cur).length, wide = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w.text) ? 2.5 : 1;
      if (/[.?!。？！…]$/.test(w.text) && len * wide > 12) flush();
      else if ((/[,;:，、；]$/.test(w.text) && len * wide > 55) || len * wide > 95) flush();
    }
    if (cur.length) flush();
    return out;
  }

  // ---------------------------------------------------------------- phong chu
  // Phong tai ve nam trong thu muc fonts/ cua repo (OFL), ghim theo ma commit, chi tai khi can.
  const FONT_BASE = 'https://raw.githubusercontent.com/giapducthang/translate-iphone/7c0c0cef14d1eb9ff0108c723c41c571dcd2270f/fonts/';
  const SANS = '-apple-system, system-ui, sans-serif';
  // w: khoang do day (phong lien mach), b: co ban dam rieng, k: he so co chu de cac phong trong to bang nhau
  const FONTS = {
    system: { n: 'iPhone', g: 'Gọn rõ', css: SANS, w: 1 },
    round: { n: 'iPhone bo tròn', g: 'Gọn rõ', css: 'ui-rounded, "SF Pro Rounded", ' + SANS, w: 1 },
    'be-vietnam-pro': { n: 'Be Vietnam', g: 'Gọn rõ', b: 1 },
    montserrat: { n: 'Montserrat', g: 'Gọn rõ', w: '100 900', k: 0.95 },
    lexend: { n: 'Lexend', g: 'Gọn rõ', w: '100 900', k: 0.95 },
    nunito: { n: 'Nunito', g: 'Gọn rõ', w: '200 1000' },
    comfortaa: { n: 'Comfortaa', g: 'Gọn rõ', w: '300 700', k: 0.96 },
    oswald: { n: 'Oswald', g: 'Nổi bật', w: '200 700' },
    anton: { n: 'Anton', g: 'Nổi bật' },
    'baloo-2': { n: 'Baloo', g: 'Nổi bật', w: '400 800', k: 1.06 },
    'paytone-one': { n: 'Paytone', g: 'Nổi bật', k: 0.95 },
    'sigmar-one': { n: 'Sigmar', g: 'Nổi bật', k: 0.84 },
    lobster: { n: 'Lobster', g: 'Nổi bật', k: 1.06 },
    bungee: { n: 'Bungee', g: 'Nổi bật', k: 0.84 },
    bangers: { n: 'Bangers', g: 'Nổi bật', k: 1.1 },
    'patrick-hand': { n: 'Patrick Hand', g: 'Viết tay', k: 1.14 },
    mali: { n: 'Mali', g: 'Viết tay', b: 1, k: 0.96 },
    itim: { n: 'Itim', g: 'Viết tay', k: 1.06 },
    grandstander: { n: 'Grandstander', g: 'Viết tay', b: 1 },
    'dancing-script': { n: 'Dancing Script', g: 'Viết tay', w: '400 700', k: 1.2 },
    charm: { n: 'Charm', g: 'Viết tay', b: 1, k: 1.12 },
    pacifico: { n: 'Pacifico', g: 'Viết tay', k: 0.98 },
    serif: { n: 'iPhone có chân', g: 'Có chân', css: 'ui-serif, "New York", Georgia, serif', w: 1 },
    lora: { n: 'Lora', g: 'Có chân', w: '400 700' },
    'playfair-display': { n: 'Playfair', g: 'Có chân', w: '400 900', k: 1.02 },
    'jetbrains-mono': { n: 'JetBrains Mono', g: 'Máy tính', w: '100 800', k: 0.9 },
    vt323: { n: 'Màn hình cũ', g: 'Máy tính', k: 1.28 },
  };
  const fontOf = (id) => FONTS[id] || FONTS.system;
  const fontCss = (id) => fontOf(id).css || `"DV ${id}", ${SANS}`;
  const fontJobs = new Map();
  function needFont(id) {
    const f = FONTS[id];
    if (!f || f.css) return Promise.resolve();
    if (!fontJobs.has(id)) {
      const LATIN = 'U+0-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+2000-206F, U+20AC, U+2122, U+2212';
      const VIET = 'U+102-103, U+110-111, U+128-129, U+168-169, U+1A0-1A1, U+1AF-1B0, U+1EA0-1EF9, U+20AB';
      const face = async (file, range, weight) => {
        // nap tu bo nho (khong qua CSS url) nen trang chan phong la cung khong anh huong
        const ff = new FontFace('DV ' + id, await asset(file + '.woff2', null, FONT_BASE), { unicodeRange: range, weight });
        try { await ff.load(); } catch (e) { await forget(file + '.woff2', FONT_BASE); throw e; }
        document.fonts.add(ff);
      };
      const set = (tail, weight) => [face(id + tail + '-l', LATIN, weight), face(id + tail + '-v', VIET, weight)];
      const all = f.b ? [...set('', '100 500'), ...set('-b', '501 900')] : set('', f.w || '100 900');
      fontJobs.set(id, Promise.all(all).then(() => { lookRev++; }, (e) => { fontJobs.delete(id); throw e; }));
    }
    return fontJobs.get(id);
  }

  // ---------------------------------------------------------------- phu de tu ve: to mau tung chu theo loi dang noi
  const rgba = (hex, a) => `rgba(${[1, 3, 5].map((k) => parseInt(hex.substr(k, 2), 16)).join(',')},${a})`;
  const ink = (hex) => {   // chu den hay trang cho de doc tren mau nen
    const [r, g, b] = [1, 3, 5].map((k) => { const c = parseInt(hex.substr(k, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1d1428' : '#ffffff';
  };
  const ring = (r, c, n) => Array.from({ length: n }, (_, i) => `${(Math.cos(i / n * 2 * Math.PI) * r).toFixed(3)}em ${(Math.sin(i / n * 2 * Math.PI) * r).toFixed(3)}em 0 ${c}`).join(',');
  const EDGES = {
    none: () => 'none',
    shadow: (c) => `0 .06em .12em ${rgba(c, 0.9)}, 0 .12em .6em ${rgba(c, 0.6)}`,
    outline: (c) => ring(0.06, c, 12),
    thick: (c) => ring(0.13, c, 20) + ',' + ring(0.07, c, 12),
    glow: (c) => `0 0 .1em ${c}, 0 0 .3em ${c}, 0 0 .7em ${rgba(c, 0.8)}, 0 0 1.2em ${rgba(c, 0.5)}`,
    block: (c) => [1, 2, 3, 4, 5].map((i) => `${(i * 0.028).toFixed(3)}em ${(i * 0.028).toFixed(3)}em 0 ${c}`).join(','),
  };
  const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Mot khung phu de, dung chung cho video that, khung xem truoc va cac o mau. c: cau hinh kieu chu
  class CaptionBox {
    constructor(c) {
      this.c = c || cfg;
      const make = (tag, css) => { const d = document.createElement(tag); d.style.cssText = css; return d; };
      this.box = make('div', 'position:absolute;box-sizing:border-box;text-align:center;pointer-events:none;visibility:hidden;width:max-content;-webkit-text-size-adjust:none');
      this.orig = make('div', 'margin:0 0 .22em;font-weight:500;font-size:.8em'); this.origRun = make('span', '');
      this.main = make('div', ''); this.run = make('span', '');
      this.orig.appendChild(this.origRun); this.main.appendChild(this.run);
      this.box.append(this.orig, this.main);
      this.item = null; this.bits = [];
    }
    // vung hien video: x, y, w, h (px)
    layout(x, y, w, h, scale) {
      const s = this.box.style, sig = [x, y, w, h, scale, cfg.subPos, cfg.subWidth, this.rev].join();
      if (sig === this.sig) return;
      this.sig = sig;
      const most = Math.round(w * cfg.subWidth / 100);
      s.maxWidth = most + 'px'; s.width = 'max-content';
      // Chia dong can doi: tim be ngang nho nhat ma so dong khong tang (text-wrap: balance cua Safari khong on dinh o day)
      const tall = this.box.offsetHeight;
      let lo = Math.floor(most * 0.45), hi = this.box.offsetWidth;
      if (hi >= most - 1) { hi = most; while (hi - lo > 3) { const m = (lo + hi) >> 1; s.width = m + 'px'; if (this.box.offsetHeight > tall || this.box.scrollWidth > m + 1) lo = m; else hi = m; } s.width = hi + 'px'; }
      // nen om sat dong dai nhat
      const wide = [this.main, this.orig].map((e) => { const g = document.createRange(); g.selectNodeContents(e); const q = g.getBoundingClientRect(); return this.turned ? q.height : q.width; });
      s.width = Math.ceil(Math.max(...wide) + 2 * parseFloat(s.paddingLeft || 0)) + 1 + 'px';
      const b = this.box.offsetHeight, pad = Math.min(14, h * 0.05), free = Math.max(0, h - b - pad * 2);
      s.left = Math.round(x + (w - this.box.offsetWidth) / 2) + 'px';
      s.top = Math.round(y + pad + free * (1 - cfg.subPos / 100)) + 'px';
    }
    style(scale) {
      const c = this.c, s = this.box.style, f = fontOf(c.subFont), px = c.subSize * (scale || 1) * (f.k || 1);
      needFont(c.subFont).catch(() => {});   // chua co mang: tam dung phong cua may
      s.fontFamily = fontCss(c.subFont);
      s.fontSize = px.toFixed(1) + 'px';
      s.fontWeight = f.w || f.b ? c.subWeight : 400;
      s.fontSynthesis = 'none';
      s.wordSpacing = c.subMode === 'pop' ? '.24em' : c.subMode === 'box' || c.subEdge === 'thick' ? '.1em' : 'normal';
      s.textTransform = c.subCase === 'upper' ? 'uppercase' : 'none';
      s.textShadow = (EDGES[c.subEdge] || EDGES.none)(c.subEdgeColor);
      const back = c.subBgA ? rgba(c.subBg, c.subBgA) : 'transparent', lines = c.subBack === 'line' && c.subBgA > 0;
      s.lineHeight = lines ? '1.62' : '1.36';
      s.padding = lines ? '0' : `${(px * 0.26).toFixed(1)}px ${(px * 0.6).toFixed(1)}px`;
      s.borderRadius = c.subRadius + 'px';
      s.background = lines ? 'transparent' : back;
      const glass = c.subBack === 'glass' ? 'blur(14px) saturate(1.5)' : 'none';
      s.setProperty('-webkit-backdrop-filter', glass); s.setProperty('backdrop-filter', glass);
      s.boxShadow = c.subBack === 'glass' ? 'inset 0 0 0 1px rgba(255,255,255,.28)' : 'none';
      for (const r of [this.run, this.origRun]) {   // nen om tung dong
        r.style.background = lines ? back : 'transparent'; r.style.padding = lines ? '.14em .42em' : '0';
        r.style.borderRadius = lines ? Math.min(c.subRadius, px * 0.6) + 'px' : '0';
        r.style.setProperty('-webkit-box-decoration-break', 'clone'); r.style.setProperty('box-decoration-break', 'clone');
      }
      this.main.style.color = c.subColor;
      this.orig.style.color = c.subOrig;
      this.orig.style.display = cfg.dual && this.item && this.item.orig ? '' : 'none';
      this.rev = (this.rev || 0) + 1;
      this.at = null;
      for (const b of this.bits) this.dress(b.e);
    }
    dress(e) {
      const pop = this.c.subMode === 'pop';
      e.style.cssText = calmMotion ? '' : `transition:${pop ? 'transform .14s ease-out' : this.c.subMode === 'reveal' ? 'opacity .16s' : 'none'}`;
      if (pop) e.style.display = 'inline-block';
    }
    set(item, scale) {
      this.item = item;
      this.run.textContent = ''; this.bits = [];
      this.origRun.textContent = (item && item.orig) || '';
      if (item) {
        // tieng khong co dau cach (Trung, Nhat, Thai...) thi tach theo ky tu
        const spaced = /\s/.test(item.text) || item.text.length < 12;
        const parts = spaced ? item.text.split(/(\s+)/) : [...item.text];
        let n = 0;
        for (const p of parts) {
          if (!p) continue;
          if (/^\s+$/.test(p)) { this.run.appendChild(document.createTextNode(' ')); continue; }
          const e = document.createElement('span');
          e.textContent = p;
          this.run.appendChild(e);
          this.bits.push({ e, from: n }); n += p.length;
        }
        this.total = n || 1;
      }
      this.box.style.visibility = item ? 'visible' : 'hidden';
      this.style(scale);
    }
    // phan cau da noi xong (0..1): theo moc thoi gian tung tu cua cau goc neu co, khong thi theo thoi gian
    static progress(item, t) {
      if (!item.words) return (t - item.start) / Math.max(0.3, item.end - item.start);
      let done = 0, all = 0;
      for (const w of item.words) {
        all += w.n;
        if (t >= w.end) done += w.n; else if (t > w.start) done += w.n * (t - w.start) / Math.max(0.05, w.end - w.start);
      }
      return all ? done / all : 1;
    }
    paint(t) {
      if (!this.item || !this.bits.length) return;
      const mode = this.c.subMode, one = mode === 'word' || mode === 'box' || mode === 'pop';   // chi mot chu duoc lam noi
      let at = mode === 'off' ? -2 : -1;
      if (mode !== 'off') {
        const p = CaptionBox.progress(this.item, t) * this.total;
        if (p > 0) for (let i = 0; i < this.bits.length && this.bits[i].from < p; i++) at = i;
        if (one && p >= this.total) at = this.bits.length;
      }
      if (at === this.at) return;
      this.at = at;
      const now = this.c.subNow;
      this.bits.forEach(({ e }, i) => {
        const on = one ? i === at : i <= at, s = e.style;
        s.color = !on || at === -2 ? '' : mode === 'box' ? ink(now) : now;
        if (mode === 'box') {   // o mau lot duoi chu, khong lam xo lech dong chu
          s.background = on ? now : ''; s.boxShadow = on ? `0 0 0 .13em ${now}` : ''; s.borderRadius = on ? '.1em' : ''; s.textShadow = on ? 'none' : '';
        } else if (mode === 'pop') s.transform = on && !calmMotion ? 'scale(1.16)' : '';
        else if (mode === 'reveal') { s.opacity = on ? '1' : '0'; s.color = i === at ? now : ''; }
      });
    }
  }
  // Phu de tren video dang xem. Khi iPhone chuyen sang trinh phat toan man hinh rieng thi track goc se hien thay.
  class Captions {
    constructor(video) {
      this.video = video; this.items = []; this.box = new CaptionBox(); this.alive = true;
      this.host = document.createElement('div');
      this.host.dataset.dv = 'subs';
      this.host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none';
      sealed(this.host).appendChild(this.box.box);
      const loop = () => { if (!this.alive) return; try { this.draw(); } catch (e) { /* khung sau thu lai */ } requestAnimationFrame(loop); };
      loop();
    }
    static native(v) {
      return !!v.webkitDisplayingFullscreen || (!!v.webkitPresentationMode && v.webkitPresentationMode !== 'inline') ||
        document.fullscreenElement === v || document.pictureInPictureElement === v;
    }
    add(item) { this.items.push(item); this.items.sort((a, b) => a.start - b.start); }
    clear(from) { this.items = this.items.filter((i) => i.end <= from); }
    draw() {
      const full = document.fullscreenElement, home = full && full !== this.video ? full : document.documentElement;
      if (this.host.parentNode !== home) home.appendChild(this.host);
      const v = this.video, t = v.currentTime;
      let item = null;
      if (!Captions.native(v)) for (const i of this.items) { if (i.start > t) break; if (t < i.end) item = i; }
      const own = stage && stage.video === v ? stage : null, f = own && own.frame();
      const r = own ? { left: 0, top: 0, right: f.w, width: f.w, height: f.h - (own.awake ? 62 : 0) } : v.getBoundingClientRect();
      const wide = own ? f.w : window.innerWidth, scale = Math.min(1.7, Math.max(0.8, Math.min(r.width, wide) / 390));
      this.host.style.transformOrigin = '0 0'; this.host.style.transform = own ? own.css() : 'none';
      this.box.turned = !!(f && f.turned);
      if (item !== this.box.item || scale !== this.scale || this.look !== lookRev) {
        if (item !== this.box.item) this.box.set(item, scale); else this.box.style(scale);
        this.scale = scale; this.look = lookRev;
      }
      if (!item) return;
      const x = Math.max(0, r.left), w = Math.min(wide, r.right) - x;   // chi tinh phan video nhin thay
      this.box.layout(x, r.top, w, r.height, scale);
      this.box.paint(t);
    }
    stop() { this.alive = false; this.host.remove(); }
  }

  // ---------------------------------------------------------------- phien dich cho mot video
  const ourTracks = new WeakMap();
  function trackFor(video) {
    let t = ourTracks.get(video);
    if (!t) { t = video.addTextTrack('subtitles', 'Dịch', 'vi'); ourTracks.set(video, t); }
    return t;
  }
  class Job {
    constructor(video, status, onend) {
      this.video = video; this.status = status; this.onend = onend;
      this.alive = true; this.queue = []; this.sending = false; this.srcUrl = video.currentSrc; this.srcObj = video.srcObject;
      this.caps = new Captions(video); this.track = trackFor(video); this.clear(0); this.track.mode = 'hidden';
      this.run = null; this.runs = new Map(); this.runId = 0; this.gen = 0; this.busy = false; this.lateUntil = 0; this.sl = this.lang = cfg.src; translate.by = '';
    }
    clear(from) {
      const m = this.track.mode;
      if (m === 'disabled') this.track.mode = 'hidden';
      for (const c of [...(this.track.cues || [])]) if (c.endTime > from) this.track.removeCue(c);
      this.track.mode = m;
      this.caps.clear(from);
    }
    stop(text, changed) {
      if (!this.alive) return;
      this.alive = false;
      if (this.engine) this.engine.stop();
      if (this.giveBack) this.giveBack();
      kept = null;
      this.clear(0); this.track.mode = 'disabled'; this.caps.stop();
      this.onend(text || 'Đã dừng.', changed);
    }
    fail(e) { console.error('[Dich video]', e); this.stop('Lỗi: ' + ((e && e.message) || e)); }

    // items: {text, start, end, gen}
    extra() { return (this.sl === 'auto' ? '' : ' · ' + langName(this.sl)) + (translate.by && !this.trErr ? ' · ' + translate.by : '') + (offline.note ? ' · ' + offline.note : '') + (this.trErr || ''); }
    push(items) { this.queue.push(...items); if (!this.sending) this.flush(); }
    async flush() {
      this.sending = true;
      await sleep(120);
      while (this.alive && this.queue.length) {
        const batch = [];
        let n = 0;
        while (this.queue.length && batch.length < 20 && n < 1200) { const q = this.queue.shift(); batch.push(q); n += q.text.length; }
        let tr;
        try { tr = await translate(batch.map((b) => b.text), googleCode(this.sl), cfg.dst); this.trErr = ''; } catch (e) {
          tr = batch.map((b) => b.text); this.trErr = ' · chưa dịch được (' + e.message + '), đang hiện câu gốc';
        }
        if (!this.alive) break;
        batch.forEach((b, i) => { if (b.gen === undefined || b.gen === this.gen) this.show(b, tr[i] || b.text); });
      }
      this.sending = false;
    }
    show(b, text) {
      let { start, end, words } = b;
      end = Math.max(end + 0.3, start + 1.2);
      const now = this.video.currentTime;
      if (end < now + 0.8 && now - end < 10) {   // dich xong hoi tre: hien ngay bay gio thay vi bo mat cau
        start = Math.max(now, Math.min(this.lateUntil, now + 6)); end = start + Math.min(4, Math.max(1.8, text.length / 18));
        this.lateUntil = end; words = null;
      }
      this.caps.add({ start, end, text, words, orig: text !== b.text ? b.text : '' });
      const both = cfg.dual && text !== b.text ? b.text + '\n' + text : text;
      const cue = new VTTCue(start, end, both.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
      this.track.addCue(cue);
      this.count = (this.count || 0) + 1;
    }

    async start() {
      try {
        this.status('Đang tìm phụ đề có sẵn…');
        if (await this.fromTracks()) return;
        if (!this.alive) return;
        this.status('Đang tìm âm thanh của video…');
        let src = null, why = '';
        try { src = await findSource(this.video); } catch (e) {
          if (e.revived) return this.stop('Đang nạp lại video để lấy âm thanh…', true);
          why = e.message;
        }
        if (!this.alive) return;
        if (!src) throw new Error(why || 'không lấy được âm thanh');
        if (this.lang === 'auto') {
          const lang = await this.detect(src);
          if (!this.alive) return;
          this.sl = this.lang = lang;
        }
        if (cfg.via === 'device' && offlinePair(this.lang, cfg.dst)) {
          const show = setInterval(() => { if (this.alive && offline.note) this.status(offline.note[0].toUpperCase() + offline.note.slice(1)); }, 300);
          try { await offline.get(); } finally { clearInterval(show); }
          if (!this.alive) return;
        }
        await this.loadEngine();
        if (!this.alive) return;
        this.status('Đang nghe đoạn đầu…');
        this.ahead(src);
      } catch (e) { this.fail(e); }
    }

    async fromTracks() {
      const v = this.video, dst = baseLang(cfg.dst);
      const list = [...v.textTracks].filter((t) => t !== this.track && /subtitles|captions/.test(t.kind));
      if (!list.length) return false;
      const ready = list.find((t) => baseLang(t.language) === dst && !/^zh/.test(cfg.dst));
      const pick = ready || list.find((t) => baseLang(t.language) === baseLang(cfg.src)) || list.find((t) => t.mode === 'showing') || list[0];
      const old = pick.mode;
      this.giveBack = () => { this.giveBack = null; try { pick.mode = old; } catch (e) { /* bo qua */ } };   // tra lai phu de cua trang khi ngung dich
      pick.mode = 'hidden';
      for (let i = 0; i < 16 && !(pick.cues && pick.cues.length); i++) await sleep(250);
      if (!this.alive) return true;
      if (!(pick.cues && pick.cues.length)) { this.giveBack(); return false; }
      const seen = new WeakSet();
      this.sl = pick.language ? baseLang(pick.language) : 'auto';
      const tick = () => {
        if (!this.check()) return;
        if (pick.mode === 'disabled' || pick.mode === 'showing') pick.mode = 'hidden';
        const t = v.currentTime, items = [];
        for (const c of pick.cues || []) {
          if (seen.has(c) || c.endTime < t - 5 || c.startTime > t + 120) continue;
          seen.add(c);
          const text = String(c.text || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
          if (text) items.push({ text, start: c.startTime, end: c.endTime });
        }
        if (items.length) this.push(items);
        this.status((ready ? 'Dùng phụ đề có sẵn' : 'Đang dịch phụ đề có sẵn') + this.extra());
        setTimeout(tick, 700);
      };
      tick();
      return true;
    }

    parts() {
      return (this.common = this.common || Promise.all([asset('web/tinyasr.wasm'), asset('web/tinyasr-relaxed.wasm').catch(() => null), asset('models/silero_vad.onnx.gz')]));
    }
    // Nghe phan sap xem de doan ngon ngu. Can it nhat vai giay tieng noi; cang nghe nhieu thi cang de chap nhan
    async detect(src) {
      this.status('Đang chuẩn bị đoán ngôn ngữ…');
      const [[wasm, relaxed, vad], lid] = await Promise.all([this.parts(), asset('models/tinylid.bin.gz')]);
      if (!this.alive) return;
      let got = null;
      const ask = (m) => new Promise((ok, no) => { got = { ok, no }; this.engine.send(m); });
      const engine = await startEngine((m) => { if (!got) return; if (m.type === 'error') got.no(new Error(m.text)); else got.ok(m); });
      if (!this.alive) return engine.stop();
      this.engine = engine;
      const NEED = [[4, 0.8], [8, 0.6], [15, 0.5]], ENOUGH = 28, LEAST = 0.4, FAR = 180;
      try {
        await ask({ type: 'lidinit', wasm, relaxed, vad, lid, langs: Object.values(MODELS).flat().join(',') });
        let pos = this.video.currentTime, first = pos, errors = 0;
        while (this.check()) {
          const t = this.video.currentTime;
          if (t > pos + 3 || t < first - 1) pos = first = t;   // nguoi xem vua tua
          this.status('Đang nghe để đoán ngôn ngữ…');
          if (pos - t > FAR) { await sleep(500); continue; }   // mo dau dai khong co tieng noi: doi xem toi
          let c;
          try { c = await src.next(pos); errors = 0; } catch (e) {
            if (++errors >= 3) throw e;
            await sleep(1000); continue;
          }
          if (!this.check()) return;
          if (c && c.wait) { await sleep(400); continue; }
          const r = await ask({ type: 'lid', pcm: c ? c.pcm : new Float32Array(0) });
          if (NEED.some(([s, p]) => r.sec >= s && r.p >= p) || ((!c || r.sec >= ENOUGH) && r.p >= LEAST)) return r.lang;
          if (!c || r.sec >= ENOUGH) throw new Error('chưa đoán được ngôn ngữ của video. Hãy chọn ngôn ngữ ở mục Video nói');
          pos = Math.max(c.end, pos + 0.1);
        }
      } finally { engine.stop(); if (this.engine === engine) this.engine = null; }
    }
    async loadEngine() {
      const model = modelOf(this.lang);
      const mb = (n) => (n / 1048576).toFixed(0);
      const [wasm, relaxed, vad] = await this.parts();
      const asr = await asset(`models/${model}.tzf.gz`, (n, t) => this.alive && this.status(`Tải mô hình: ${mb(n)}${t ? '/' + mb(t) : ''} MB (chỉ lần đầu)${this.extra()}`));
      if (!this.alive) return;
      this.status('Đang nạp mô hình…' + this.extra());
      await new Promise((ok, no) => {
        startEngine((m) => {
          if (m.type === 'ready') ok();
          else if (m.type === 'error') { no(new Error(m.text)); if (this.alive) this.fail(new Error(m.text)); } else if (this.alive) this.onEngine(m);
        }).then((e) => {
          if (!this.alive) { e.stop(); return ok(); }
          this.engine = e;
          e.send({ type: 'init', wasm, relaxed, vad, asr }, e.kind === 'worker' ? [asr] : []);
        }, no);
      });
    }
    onEngine(m) {
      const run = this.runs.get(m.id);
      if (m.type === 'words' && run && run.gen === this.gen) {
        this.push(toLines(m.words).map((l) => ({
          text: l.text, start: l.start + run.start, end: l.end + run.start, gen: run.gen,
          words: l.words.map((w) => ({ n: w.n, start: w.start + run.start, end: w.end + run.start })),
        })));
      } else if (m.type === 'ack' && m.id === this.runId) this.busy = false;
    }
    check() {
      if (!this.alive) return false;
      if (!this.video.isConnected || this.video.currentSrc !== this.srcUrl || this.video.srcObject !== this.srcObj) { this.stop('Video đã đổi, đang chuyển sang video mới…', true); return false; }
      const mode = Captions.native(this.video) ? 'showing' : 'hidden';   // toan man hinh cua iPhone: dung track goc
      if (this.track.mode !== mode) this.track.mode = mode;
      return true;
    }

    newRun(t, keep) {
      if (!keep) { this.gen++; this.runs.clear(); }
      const run = { id: ++this.runId, gen: this.gen, start: t, end: t, fresh: true, keep: !!keep, eof: false };
      this.runs.set(run.id, run); this.busy = false;
      return (this.run = run);
    }
    // nhan dang truoc phan sap xem
    async ahead(src) {
      let errors = 0, waits = 0;
      while (this.check()) {
        const v = this.video, t = v.currentTime, r = this.run;
        if (!v.seeking && (!r || t < r.start - 0.5 && !r.keep || t < r.first - 0.5 || t > r.end + 3)) this.newRun(t).first = t;
        const run = this.run;
        if (run && !this.busy && !run.eof && run.end - t < AHEAD) {
          this.busy = true;
          try {
            const c = await src.next(run.end);
            if (!this.alive) return;
            if (run !== this.run) continue;
            if (!c) {
              run.eof = true;
              if (!run.fresh) this.engine.send({ type: 'fend', id: run.id }); else this.busy = false;
            } else if (c.wait) {
              // trang chua nap them: neu sap xem toi noi thi bat bo nhan dang tra ket qua phan da co
              this.busy = false; waits++;
              if (!run.fresh && run.end - t < 6 && !v.paused) {
                this.engine.send({ type: 'fend', id: run.id });
                this.newRun(run.end, true).first = run.first;
              }
            } else {
              waits = 0;
              let pcm = c.pcm;
              if (run.fresh && !run.keep) {
                run.start = c.start; run.first = Math.min(run.first, c.start); this.clear(c.start);
              } else {   // noi lien mach voi doan truoc: them im lang hoac cat phan trung
                const gap = Math.round((c.start - run.end) * RATE);
                if (gap > 0) { const a = new Float32Array(pcm.length + gap); a.set(pcm, gap); pcm = a; } else if (gap < 0) pcm = pcm.slice(-gap);
              }
              if (run.fresh) { this.engine.send({ type: 'fstart', lang: this.lang }); run.fresh = false; }
              run.end = c.end;
              this.engine.send({ type: 'fpush', id: run.id, pcm });
            }
            errors = 0;
          } catch (e) {
            if (++errors >= 3) return this.fail(e);
            this.busy = false; await sleep(1000);
          }
        }
        const got = this.run ? Math.max(0, Math.round(this.run.end - t)) : 0;
        this.status((waits > 20 && !got ? `${src.name}: đang chờ trang tải thêm video` : `${src.name}: đã nghe trước ${got} giây`) + this.extra());
        await sleep(300);
      }
    }
  }

  // ---------------------------------------------------------------- giao dien
  // Khong dung innerHTML (YouTube chan). CSS nap bang adoptedStyleSheets nen CSP cua trang khong chan duoc.
  // Icon net: Lucide (ISC License, https://lucide.dev)
  const ICONS = {
    translate: ['m5 8 6 6', 'm4 14 6-6 2-3', 'M2 5h12', 'M7 2h1', 'm22 22-5-10-5 10', 'M14 18h6'],
    captions: ['M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M7 15h4m4 0h2M7 11h2m4 0h4'],
    voice: ['M2 10v3', 'M6 6v11', 'M10 3v18', 'M14 8v7', 'M18 5v13', 'M22 10v3'],
    bubble: ['M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719'],
    globe: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20', 'M2 12h20'],
    gear: ['M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'],
    close: ['M18 6 6 18', 'm6 6 12 12'],
    down: ['m6 9 6 6 6-6'],
    right: ['M5 12h14', 'm12 5 7 7-7 7'],
    check: ['M20 6 9 17l-5-5'],
    image: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M9 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4', 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
    plus: ['M5 12h14', 'M12 5v14'],
    expand: ['M8 3H5a2 2 0 0 0-2 2v3', 'M21 8V5a2 2 0 0 0-2-2h-3', 'M3 16v3a2 2 0 0 0 2 2h3', 'M16 21h3a2 2 0 0 0 2-2v-3'],
    turn: ['M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8', 'M21 3v5h-5'],
    play: ['M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z'],
    pause: ['M7 5v14', 'M17 5v14'],
  };
  function svg(name, size) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    const a = { viewBox: '0 0 24 24', width: size || 22, height: size || 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
    for (const k in a) s.setAttribute(k, a[k]);
    for (const d of ICONS[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); }
    return s;
  }
  // h('button.primary', {text, onclick, 'aria-label': ...}, con...)
  function h(tag, props, ...kids) {
    const [name, ...cls] = tag.split('.'), e = document.createElement(name);
    if (cls.length) e.className = cls.join(' ');
    if (name === 'button') e.type = 'button';
    for (const k in props || {}) {
      if (k === 'text') e.textContent = props[k];
      else if (k === 'css') e.style.cssText = props[k];
      else if (/^(aria-|data-|role)/.test(k)) e.setAttribute(k, props[k]);
      else e[k] = props[k];
    }
    e.append(...kids.filter(Boolean));
    return e;
  }
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    .root { --rap:#241633; --ghe:#35234b; --ghe2:#47315f; --vien:rgba(246,241,255,.13); --chu:#f6f1ff; --mo:#c0b1d6; --vang:#ffd84a; --loi:#ff9d8a;
      position:fixed; left:0; top:0; width:100%; height:100%; pointer-events:none; z-index:2147483647; color:var(--chu);
      font:16px/1.4 ui-rounded,"SF Pro Rounded",-apple-system,system-ui,sans-serif; -webkit-text-size-adjust:none; }
    button, input, select { font:inherit; color:inherit; margin:0; }
    button { border:0; background:none; padding:0; cursor:pointer; touch-action:manipulation; -webkit-user-select:none; user-select:none; }
    :focus-visible { outline:3px solid var(--vang); outline-offset:2px; }
    [hidden] { display:none !important; }

    .pill { position:absolute; pointer-events:auto; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; touch-action:none; -webkit-touch-callout:none; font-weight:700; transition:transform .16s ease; }
    .pill:active { transform:scale(.95); }
    .pill svg, .demo svg, .pill canvas, .demo canvas { flex:none; pointer-events:none; }
    .demo { pointer-events:none; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; font-weight:700; }
    .busy svg path { transform-origin:center; animation:nhip 1.1s ease-in-out infinite; }
    .busy svg path:nth-child(2n) { animation-delay:-.35s; } .busy svg path:nth-child(3n) { animation-delay:-.7s; }
    @keyframes nhip { 0%,100% { transform:scaleY(1); } 50% { transform:scaleY(.45); } }

    .veil { position:absolute; inset:0; pointer-events:auto; }
    .card { position:absolute; pointer-events:auto; width:min(332px, calc(100% - 16px)); background:var(--rap); border-radius:26px; padding:6px 16px 16px; box-shadow:0 0 0 1px var(--vien), 0 18px 48px rgba(16,6,28,.5); transform-origin:var(--ox,50%) var(--oy,100%); animation:mo .2s cubic-bezier(.2,.9,.3,1.1); }
    @keyframes mo { from { opacity:0; transform:scale(.9); } }
    .bar { display:flex; align-items:center; min-height:52px; touch-action:none; }
    .bar h2 { flex:1; margin:0; font-size:19px; font-weight:700; letter-spacing:-.01em; -webkit-user-select:none; user-select:none; }
    .ico { width:44px; height:44px; border-radius:50%; display:grid; place-items:center; color:var(--mo); }
    .ico.gear { color:var(--vang); }
    .ico:active { background:var(--ghe); }
    .langs { display:grid; grid-template-columns:1fr 26px 1fr; align-items:center; background:var(--ghe); border-radius:16px; }
    .langs > svg { color:var(--mo); justify-self:center; }
    .pick { position:relative; display:block; padding:9px 14px 10px; min-width:0; }
    .pick span { display:block; font-size:13px; color:var(--mo); }
    .pick b { display:block; font-weight:600; font-size:16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pick select { position:absolute; inset:0; width:100%; height:100%; opacity:0; font-size:16px; }
    .pick:focus-within { outline:3px solid var(--vang); outline-offset:-3px; border-radius:16px; }
    .go { width:100%; min-height:52px; margin-top:12px; border-radius:16px; background:var(--vang); color:#2a1a00; font-weight:700; font-size:17px; }
    .go.on { background:var(--ghe2); color:var(--chu); }
    .go:active { filter:brightness(.92); }
    .wide { width:100%; min-height:48px; margin-top:8px; border-radius:16px; background:var(--ghe); font-weight:600; display:flex; align-items:center; justify-content:center; gap:9px; }
    .wide svg { color:var(--vang); }
    .note { margin:12px 2px 0; font-size:14px; line-height:1.45; color:var(--mo); overflow-wrap:anywhere; }
    .note.bad { color:var(--loi); }
    .load { height:6px; border-radius:3px; background:var(--ghe2); margin-top:12px; overflow:hidden; }
    .load i { display:block; height:100%; width:0; background:var(--vang); border-radius:3px; transition:width .3s; }

    .sheet { position:absolute; left:0; right:0; bottom:0; margin:0 auto; width:100%; max-width:520px; height:min(78%, 700px); pointer-events:auto; display:flex; flex-direction:column; background:var(--rap); border-radius:28px 28px 0 0; box-shadow:0 0 0 1px var(--vien), 0 -18px 60px rgba(16,6,28,.55); animation:len .28s cubic-bezier(.2,.85,.25,1); overflow:hidden; }
    @keyframes len { from { transform:translateY(100%); } }
    .sheet .bar { padding:4px 8px 0 20px; min-height:58px; flex:none; position:relative; }
    .sheet .bar::before { content:""; position:absolute; top:7px; left:50%; width:40px; height:5px; margin-left:-20px; border-radius:3px; background:var(--ghe2); }
    .done { min-height:44px; padding:0 14px; color:var(--vang); font-weight:700; }
    .screen { position:relative; flex:none; height:148px; margin:0 16px; border-radius:18px; overflow:hidden; background:linear-gradient(#5f7fb8 0%, #b98fb4 38%, #f3b28c 60%, #2d3350 60.5%, #171a30 100%); }
    .screen::before { content:""; position:absolute; left:62%; top:32%; width:44px; height:44px; border-radius:50%; background:#ffe6b8; clip-path:inset(0 0 4px 0); }
    .screen::after { content:""; position:absolute; left:0; right:0; top:44%; height:17%; background:#443a63; clip-path:polygon(0 70%, 12% 30%, 22% 62%, 36% 8%, 52% 74%, 64% 48%, 78% 82%, 90% 40%, 100% 66%, 100% 100%, 0 100%); }
    .screen .subs { position:absolute; inset:0; z-index:1; }
    .screen .duo { position:absolute; inset:0; z-index:1; display:flex; align-items:center; justify-content:center; gap:22px; }
    .tabs { flex:none; display:grid; grid-auto-flow:column; grid-auto-columns:1fr; margin:12px 16px 0; border-bottom:1px solid var(--vien); }
    .tabs button { min-height:46px; color:var(--mo); font-weight:600; border-bottom:3px solid transparent; margin-bottom:-1px; }
    .tabs button[aria-selected=true] { color:var(--chu); border-color:var(--vang); }
    .body { flex:1; overflow-y:auto; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; padding:4px 20px 64px; }
    .body h3 { margin:24px 0 4px; font-size:17px; font-weight:700; }
    .row { padding:13px 0; border-bottom:1px solid var(--vien); }
    .row:last-child { border-bottom:0; }
    .line { display:flex; align-items:center; gap:12px; width:100%; min-height:30px; text-align:left; }
    .line > span:first-child { flex:1; }
    .line small { display:block; font-size:13.5px; color:var(--mo); line-height:1.35; }
    .line output { color:var(--mo); font-variant-numeric:tabular-nums; }
    .chip { width:46px; height:28px; border-radius:9px; box-shadow:inset 0 0 0 2px rgba(255,255,255,.35); flex:none; }
    .palette { display:grid; grid-template-columns:repeat(6,1fr); gap:6px; padding-top:12px; }
    .sw { position:relative; height:44px; border-radius:12px; box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.28); display:grid; place-items:center; overflow:hidden; }
    .sw.any { background:conic-gradient(from 210deg,#ff5a5a,#ffd84a,#4be08a,#4ac7ff,#a06bff,#ff5fb0,#ff5a5a); color:#fff; }
    .sw input { position:absolute; inset:0; width:100%; height:100%; opacity:0; }
    input[type=range] { -webkit-appearance:none; appearance:none; display:block; width:100%; height:36px; background:none; margin-top:2px; touch-action:pan-y; }
    input[type=range]::-webkit-slider-runnable-track { height:6px; border-radius:3px; background:linear-gradient(90deg,var(--vang) var(--v,50%),var(--ghe2) var(--v,50%)); }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:28px; height:28px; margin-top:-11px; border-radius:50%; background:var(--chu); border:0; box-shadow:0 2px 8px rgba(0,0,0,.4); }
    .seg { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:4px; margin-top:10px; padding:4px; background:var(--ghe); border-radius:14px; }
    .seg button { min-height:40px; border-radius:10px; font-size:15px; color:var(--mo); padding:0 4px; }
    .seg button[aria-pressed=true] { background:var(--chu); color:var(--rap); font-weight:700; }
    .chips { display:flex; gap:6px; overflow-x:auto; margin:6px -20px 0; padding:4px 20px; scrollbar-width:none; }
    .chips::-webkit-scrollbar { display:none; }
    .chips button { flex:none; min-height:40px; padding:0 15px; border-radius:20px; color:var(--mo); font-weight:600; font-size:15px; }
    .chips button[aria-pressed=true] { background:var(--ghe2); color:var(--chu); }
    .gal { display:grid; grid-template-columns:1fr 1fr; gap:14px 10px; padding:10px 0 6px; }
    .tile { position:relative; min-width:0; }
    .tile > button:first-child { display:block; width:100%; text-align:center; }
    .tile i { display:grid; place-items:center; height:78px; border-radius:16px; overflow:hidden; font-style:normal; background:linear-gradient(165deg,#6f8fc9 0%,#a58bb5 45%,#4a4270 100%); }
    .tile i.plain { background:var(--ghe); font-size:23px; line-height:1.3; padding:0 8px; white-space:nowrap; }
    .tile i.add { background:none; box-shadow:inset 0 0 0 2px var(--ghe2); color:var(--vang); }
    .tile span.cap { display:block; margin-top:7px; font-size:14px; color:var(--mo); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .tile > button[aria-pressed=true] i { box-shadow:0 0 0 3px var(--vang); } .tile > button[aria-pressed=true] span.cap { color:var(--chu); font-weight:600; }
    .tile .del { position:absolute; right:-2px; top:-6px; width:40px; height:40px; display:grid; place-items:center; } .tile .del b { width:26px; height:26px; border-radius:50%; background:var(--chu); color:var(--rap); display:grid; place-items:center; }
    .seg.many { grid-auto-flow:row; grid-template-columns:repeat(3,1fr); }
    .icons { display:grid; grid-template-columns:repeat(6,1fr); gap:6px; padding-top:12px; }
    .icons > * { position:relative; height:48px; border-radius:14px; background:var(--ghe); display:grid; place-items:center; font-size:22px; overflow:hidden; }
    .icons > [aria-pressed=true] { background:var(--chu); color:var(--rap); }
    .icons input { position:absolute; inset:0; width:100%; height:100%; opacity:0; }
    .text { width:100%; min-height:48px; margin-top:10px; padding:0 14px; border:0; border-radius:14px; background:var(--ghe); font-size:16px; }
    .text::placeholder { color:var(--mo); }
    .switch { flex:none; width:52px; height:32px; border-radius:16px; background:var(--ghe2); padding:3px; transition:background .18s; }
    .switch::after { content:""; display:block; width:26px; height:26px; border-radius:50%; background:var(--chu); transition:transform .18s; }
    [aria-checked=true] > .switch { background:var(--vang); } [aria-checked=true] > .switch::after { transform:translateX(20px); background:#2a1a00; }
    .act { min-height:44px; padding:0 16px; border-radius:13px; background:var(--ghe); font-weight:600; font-size:15px; }
    .act.hot { background:var(--vang); color:#2a1a00; }
    @media (max-height:480px) { .sheet { height:96%; } .screen { height:92px; } }
    @media (prefers-reduced-motion:reduce) { *, *::before { animation:none !important; transition:none !important; } }
  `;
  const SWATCHES = ['#ffffff', '#ffd84a', '#ff9f43', '#ff6b6b', '#ff7ac6', '#b58cff', '#5fb4ff', '#3ee6d0', '#6be675', '#c9c4d4', '#1d1428'];
  // Cac kieu phu de dung san. Muc nao khong ghi thi lay theo PLAIN.
  const PLAIN = { subFont: 'system', subWeight: 600, subMode: 'fill', subColor: '#ffffff', subNow: '#ffd84a', subOrig: '#c9d8ff', subBg: '#000000', subBgA: 0, subBack: 'box', subEdge: 'none', subEdgeColor: '#000000', subRadius: 10, subCase: 'none' };
  const LOOKS = {
    'Phim': {
      'Rạp phim': { subBgA: 0.62 },
      'Băng cũ': { subColor: '#ffe45c', subNow: '#ffffff', subOrig: '#ffffff', subEdge: 'outline', subRadius: 0 },
      'Tài liệu': { subFont: 'be-vietnam-pro', subNow: '#7fd1ff', subBgA: 0.8, subBack: 'line', subRadius: 0 },
      'Tiểu thuyết': { subFont: 'lora', subNow: '#ffc98a', subOrig: '#e8dcc8', subEdge: 'shadow' },
      'Đen trắng': { subFont: 'playfair-display', subWeight: 800, subNow: '#8d8d8d', subOrig: '#cfcfcf', subBgA: 0.92, subBack: 'line', subRadius: 0 },
      'Rùng rợn': { subFont: 'anton', subColor: '#efe6da', subNow: '#ff4a3d', subOrig: '#c9b9ae', subEdge: 'glow', subEdgeColor: '#5c0009', subCase: 'upper' },
    },
    'Sôi động': {
      'Nhảy chữ': { subFont: 'montserrat', subWeight: 800, subMode: 'box', subNow: '#7438ff', subEdge: 'thick', subCase: 'upper' },
      'Bật chữ': { subFont: 'baloo-2', subWeight: 800, subMode: 'pop', subNow: '#ffe14a', subEdge: 'thick' },
      'Vlog': { subFont: 'lexend', subColor: '#1d1428', subNow: '#e0246e', subOrig: '#5d5470', subBg: '#ffffff', subBgA: 0.96, subBack: 'line', subRadius: 8 },
      'Tin nóng': { subFont: 'oswald', subNow: '#ffe66b', subOrig: '#ffd9d9', subBg: '#c4161c', subBgA: 0.95, subRadius: 2, subCase: 'upper' },
      'Truyện tranh': { subFont: 'bangers', subMode: 'pop', subColor: '#ffe600', subNow: '#ffffff', subOrig: '#ffffff', subEdge: 'thick', subCase: 'upper' },
      'Hiện dần': { subFont: 'nunito', subWeight: 800, subMode: 'reveal', subNow: '#8ff0c0', subEdge: 'shadow' },
    },
    'Sắc màu': {
      'Karaoke': { subNow: '#3ee6d0', subOrig: '#ff9ed6', subBg: '#2a0f52', subBgA: 0.78, subRadius: 16 },
      'Đèn neon': { subFont: 'comfortaa', subWeight: 700, subColor: '#e6fffa', subNow: '#5dffe0', subOrig: '#bff5ea', subEdge: 'glow', subEdgeColor: '#00a896' },
      'Neon hồng': { subFont: 'pacifico', subColor: '#ffe9f6', subNow: '#ffb0e0', subOrig: '#ffd3ec', subEdge: 'glow', subEdgeColor: '#e0148a' },
      'Hoàng hôn': { subFont: 'grandstander', subColor: '#fff1dc', subNow: '#ffb454', subOrig: '#f3c4d3', subBg: '#6b2145', subBgA: 0.88, subRadius: 18 },
      'Đại dương': { subFont: 'itim', subNow: '#5fe3ff', subOrig: '#b4dcef', subBg: '#063a55', subBgA: 0.84, subRadius: 18 },
      'Kẹo ngọt': { subFont: 'paytone-one', subMode: 'pop', subNow: '#fff06b', subOrig: '#ffd3e6', subEdge: 'block', subEdgeColor: '#e8408f' },
    },
    'Nhẹ nhàng': {
      'Không nền': { subNow: '#8fe3ff', subOrig: '#dcd6e8', subEdge: 'shadow', subRadius: 0 },
      'Kính mờ': { subBg: '#ffffff', subBgA: 0.16, subBack: 'glass', subEdge: 'shadow', subRadius: 16, subFont: 'round' },
      'Giấy trắng': { subColor: '#1d1428', subNow: '#c2255c', subOrig: '#5d5470', subBg: '#ffffff', subBgA: 0.94, subRadius: 8 },
      'Sổ tay': { subFont: 'patrick-hand', subColor: '#2b2440', subNow: '#d6336c', subOrig: '#6a6078', subBg: '#fff3b0', subBgA: 0.96, subRadius: 4 },
      'Thư tình': { subFont: 'dancing-script', subWeight: 700, subNow: '#ffb9cf', subOrig: '#f4dbe4', subEdge: 'outline', subEdgeColor: '#7a1f45' },
      'Thư pháp': { subFont: 'charm', subWeight: 800, subColor: '#fbeecb', subNow: '#ffcf5a', subOrig: '#e8d6ae', subBg: '#5a1512', subBgA: 0.88, subRadius: 6 },
    },
    'Công nghệ': {
      'Lập trình': { subFont: 'jetbrains-mono', subMode: 'reveal', subColor: '#d7e3ff', subNow: '#7ee787', subOrig: '#8b9bc0', subBg: '#0f1630', subBgA: 0.92, subRadius: 8 },
      'Trò chơi cũ': { subFont: 'vt323', subMode: 'word', subColor: '#9dff8a', subNow: '#ffffff', subOrig: '#5fc04e', subBg: '#04140a', subBgA: 0.9, subRadius: 0 },
      'Khối 3D': { subFont: 'bungee', subNow: '#ffd84a', subEdge: 'block', subEdgeColor: '#3b5bff', subOrig: '#cdd6ff' },
    },
  };

  // ---------------------------------------------------------------- toan man hinh rieng
  // iPhone chi cho the <video> vao toan man hinh that, khi do khong lop chu nao cua trang hien len duoc.
  // Vi vay: ghim video kin khung nhin bang CSS (khong di chuyen the video trong trang, tranh lam dut trinh phat).
  const NEUTRAL = {
    transform: 'none', translate: 'none', rotate: 'none', scale: 'none', filter: 'none', 'backdrop-filter': 'none', '-webkit-backdrop-filter': 'none', perspective: 'none',
    'clip-path': 'none', mask: 'none', contain: 'none', 'container-type': 'normal', 'content-visibility': 'visible', 'will-change': 'auto', opacity: '1', isolation: 'auto', transition: 'none', animation: 'none',
  };
  // Ghim mot phan tu (video, hoac iframe chua video) kin man hinh; goi release() de tra nguyen trang
  class Pin {
    constructor(e) {
      this.e = e; this.saved = [];
      this.save(e);
      for (let p = e.parentNode; p; p = p.parentNode || p.host) {
        if (p.nodeType === 11) { p = p.host; if (!p) break; }
        if (p.nodeType !== 1 || p === document.documentElement) continue;
        this.save(p);
        const z = getComputedStyle(p);
        for (const k in NEUTRAL) p.style.setProperty(k, NEUTRAL[k], 'important');
        // chi nang lop voi phan tu dang tao tang xep rieng, neu khong video se nam duoi thanh tieu de cua trang
        if (z.zIndex !== 'auto' || z.position === 'fixed' || z.position === 'sticky') p.style.setProperty('z-index', '2147483600', 'important');
      }
    }
    save(e) { this.saved.push([e, e.getAttribute('style')]); }
    put(box) {   // box: {w, h, turned} - turned: xoay 90 do de xem ngang khi may khoa xoay
      const W = window.innerWidth;
      const css = {
        ...NEUTRAL, position: 'fixed', left: '0', top: '0', right: 'auto', bottom: 'auto', inset: 'auto', width: box.w + 'px', height: box.h + 'px', 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none',
        margin: '0', padding: '0', border: '0', 'border-radius': '0', 'object-fit': 'contain', 'object-position': 'center', background: '#000', visibility: 'visible', display: 'block', 'z-index': '2147483600',
        'transform-origin': '0 0', transform: box.turned ? `translate(${W}px, 0) rotate(90deg)` : 'none', 'pointer-events': this.e.tagName === 'IFRAME' ? 'auto' : 'none',
      };
      delete css.inset;
      css.left = '0px'; css.top = '0px';
      for (const k in css) this.e.style.setProperty(k, css[k], 'important');
      this.want = css.width;
    }
    // trang (vi du YouTube) hay tu dat lai kich thuoc video
    broken() { return this.e.style.getPropertyPriority('position') !== 'important' || this.e.style.getPropertyPriority('width') !== 'important' || this.e.style.width !== this.want; }
    release() {
      for (const [e, css] of this.saved) if (css === null) e.removeAttribute('style'); else e.setAttribute('style', css);
      this.saved = [];
    }
  }
  const clock = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    const p = (n) => String(n).padStart(2, '0'), hr = Math.floor(s / 3600);
    return hr ? `${hr}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
  };
  const STAGE_CSS = `
    :host { all:initial; } * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
    .stage { position:fixed; left:0; top:0; transform-origin:0 0; z-index:2147483645; color:#f6f1ff; font:600 15px/1.3 ui-rounded,"SF Pro Rounded",-apple-system,system-ui,sans-serif; touch-action:none; -webkit-user-select:none; user-select:none; -webkit-text-size-adjust:none; }
    .bars { position:absolute; inset:0; transition:opacity .2s; background:linear-gradient(rgba(20,10,32,.72),transparent 90px,transparent calc(100% - 130px),rgba(20,10,32,.8)); }
    .stage.idle .bars { opacity:0; pointer-events:none; }
    button { font:inherit; color:inherit; border:0; background:none; margin:0; padding:0; min-width:48px; height:48px; border-radius:24px; display:inline-flex; align-items:center; justify-content:center; gap:7px; touch-action:manipulation; }
    button:active { background:rgba(246,241,255,.18); } :focus-visible { outline:3px solid #ffd84a; }
    .top { position:absolute; left:12px; right:12px; top:10px; display:flex; gap:4px; } .top i { flex:1; }
    .tag { padding:0 16px 0 13px; background:#ffd84a; color:#2a1a00; font-weight:700; } .tag:active { background:#f0c630; }
    .mid { position:absolute; left:0; right:0; top:50%; margin-top:-36px; display:flex; justify-content:center; align-items:center; gap:34px; }
    .mid button { width:56px; height:56px; border-radius:50%; font-size:17px; background:rgba(36,22,51,.55); }
    .mid .play { width:72px; height:72px; background:#f6f1ff; color:#241633; }
    .low { position:absolute; left:20px; right:20px; bottom:14px; display:flex; align-items:center; gap:12px; font-variant-numeric:tabular-nums; font-size:14px; }
    input { -webkit-appearance:none; appearance:none; flex:1; min-width:0; height:44px; margin:0; background:none; touch-action:none; }
    input::-webkit-slider-runnable-track { height:6px; border-radius:3px; background:linear-gradient(90deg,#ffd84a var(--v,0%),rgba(246,241,255,.32) var(--v,0%)); }
    input::-webkit-slider-thumb { -webkit-appearance:none; width:22px; height:22px; margin-top:-8px; border-radius:50%; background:#f6f1ff; }
    [hidden] { display:none !important; }
    @media (prefers-reduced-motion:reduce) { .bars { transition:none; } }
  `;
  let stage = null;   // man hinh rieng dang mo trong khung nay
  class Stage {
    constructor(video, on) {   // on: {menu(), change(open)}
      stage = this;
      this.video = video; this.on = on; this.turned = false;
      this.scroll = [window.scrollX, window.scrollY];
      this.pin = new Pin(video);
      this.controls = video.controls; video.controls = false;
      const btn = (icon, label, fn, cls) => h('button' + (cls || ''), { 'aria-label': label, onclick: () => { fn(); this.wake(); } }, svg(icon, 24));
      this.play = h('button.play', { onclick: () => { if (video.paused) video.play().catch(() => {}); else video.pause(); this.wake(); } });
      this.bar = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Vị trí phát' });
      this.now = h('span'); this.all = h('span');
      this.bar.oninput = () => { this.drag = true; this.now.textContent = clock(this.bar.value / 1000 * video.duration); this.bar.style.setProperty('--v', this.bar.value / 10 + '%'); this.wake(); };
      this.bar.onchange = () => { video.currentTime = this.bar.value / 1000 * video.duration; this.drag = false; this.wake(); };
      const jump = (s) => { video.currentTime = Math.max(0, Math.min((video.duration || 1e9) - 0.2, video.currentTime + s)); };
      const skip = (s, t) => h('button', { text: t, 'aria-label': s < 0 ? 'Lùi 10 giây' : 'Tới 10 giây', onclick: () => { jump(s); this.wake(); } });
      this.low = h('div.low', {}, this.now, this.bar, this.all);
      this.turnBtn = btn('turn', 'Xoay ngang', () => { this.turned = !this.turned; this.fit(); });
      const menu = h('button.tag', { onclick: () => on.menu() }, svg('translate', 20), h('span', { text: 'Dịch' }));
      const bars = h('div.bars', {}, h('div.top', {}, btn('close', 'Thoát toàn màn hình', () => this.close()), h('i'), this.turnBtn, menu),
        h('div.mid', {}, skip(-10, '−10'), this.play, skip(10, '+10')), this.low);
      this.box = h('div.stage', { role: 'dialog', 'aria-label': 'Video toàn màn hình' }, bars);
      this.host = h('div', { css: 'all:initial', 'data-dv': 'stage' });
      const root = sealed(this.host);
      try { const s = new CSSStyleSheet(); s.replaceSync(STAGE_CSS); root.adoptedStyleSheets = [s]; } catch (e) { root.appendChild(h('style', { text: STAGE_CSS })); }
      root.appendChild(this.box);
      for (const t of ['click', 'touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'input', 'change']) this.host.addEventListener(t, (e) => e.stopPropagation());
      this.box.addEventListener('touchmove', (e) => { if (e.target !== this.bar) e.preventDefault(); }, { passive: false });
      this.box.addEventListener('click', (e) => {
        const p = e.composedPath()[0];
        if (p === this.box || p === bars || p.className === 'mid') { if (this.box.classList.contains('idle')) this.wake(); else this.sleep(); }
      });
      document.documentElement.appendChild(this.host);
      this.keys = (e) => { if (e.key === 'Escape') this.close(); };
      this.refit = () => this.fit();
      window.addEventListener('keydown', this.keys); window.addEventListener('resize', this.refit);
      this.fit(); this.wake(); this.tick();
      this.timer = setInterval(() => this.tick(), 250);
      on.change(true);
    }
    // khung hien video, tinh theo chieu da xoay
    frame() {
      const W = window.innerWidth, H = window.innerHeight, turned = this.turned && H > W;
      return turned ? { w: H, h: W, turned } : { w: W, h: H, turned: false };
    }
    css() { return this.frame().turned ? `translate(${window.innerWidth}px, 0) rotate(90deg)` : 'none'; }
    fit() {
      const f = this.frame();
      this.pin.put(f);
      this.box.style.width = f.w + 'px'; this.box.style.height = f.h + 'px'; this.box.style.transform = this.css();
      this.turnBtn.hidden = window.innerWidth >= window.innerHeight;
      lookRev++;
    }
    get awake() { return !this.box.classList.contains('idle'); }
    wake() { this.box.classList.remove('idle'); clearTimeout(this.idle); this.idle = setTimeout(() => { if (!this.video.paused && !this.drag) this.sleep(); }, 3200); }
    sleep() { this.box.classList.add('idle'); }
    tick() {
      const v = this.video;
      if (!v.isConnected) return this.close();
      if (this.pin.broken()) this.fit();
      const live = !Number.isFinite(v.duration) || !v.duration;
      this.low.hidden = live;
      if (!live && !this.drag) { const k = v.currentTime / v.duration; this.bar.value = Math.round(k * 1000); this.bar.style.setProperty('--v', k * 100 + '%'); this.now.textContent = clock(v.currentTime); }
      this.all.textContent = clock(v.duration);
      if (this.shown !== v.paused) {
        this.shown = v.paused; this.play.textContent = ''; this.play.appendChild(svg(v.paused ? 'play' : 'pause', 32));
        this.play.setAttribute('aria-label', v.paused ? 'Phát' : 'Tạm dừng');
        this.wake();
      }
    }
    close() {
      if (stage !== this) return;
      stage = null;
      clearInterval(this.timer); clearTimeout(this.idle);
      window.removeEventListener('keydown', this.keys); window.removeEventListener('resize', this.refit);
      this.host.remove(); this.pin.release(); this.video.controls = this.controls;
      window.scrollTo(...this.scroll);
      lookRev++;
      this.on.change(false);
    }
  }

  // ---------------------------------------------------------------- phien dich trong khung nay (trang chinh hoac iframe)
  const HINT = 'Phát video rồi bấm Bắt đầu dịch.';
  class Local {
    constructor() { this.job = null; this.follow = 0;
      this.text = ranOut ? 'Lần trước trang tự tải lại khi đang dịch trên máy, có thể do iPhone thiếu bộ nhớ. Nếu lặp lại, hãy chọn Google trong Cài đặt.' : HINT;
      this.onchange = () => {}; this.onmenu = () => {}; this.watch(); }
    get busy() { return !!this.job || this.follow > 0; }
    state() {
      const v = (this.job && this.job.video) || bestVideo(), r = v ? v.getBoundingClientRect() : null;
      return { busy: this.busy, text: this.text, has: !!v, area: r ? Math.round(r.width * r.height) : 0, playing: !!v && !v.paused, full: !!stage };
    }
    say(text) { this.text = text; this.onchange(); }
    begin(v) {
      this.job = new Job(v, (s) => this.say(s), (s, changed) => {
        this.job = null; offline.release(60000);
        if (changed) { this.follow = 30; setTimeout(() => this.chase(), 1200); }
        this.say(s);
      });
      clearTimeout(offline.idle); this.onchange(); this.job.start();
    }
    // het quang cao / sang video ke tiep / doi ngon ngu: tu dich tiep
    chase() {
      if (!this.follow || this.job) return;
      const v = bestVideo();
      if (v && v.readyState >= 1) { this.follow = 0; return this.begin(v); }
      if (--this.follow) return setTimeout(() => this.chase(), 1000);
      this.say('Video đã đổi. Bấm Bắt đầu dịch để dịch tiếp.');
    }
    start() {
      if (this.busy) return;
      const v = bestVideo();
      if (!v) return this.say('Chưa thấy video. Hãy phát video trước.');
      this.begin(v);
    }
    stop() { if (this.follow) { this.follow = 0; this.say('Đã dừng dịch.'); } else if (this.job) this.job.stop('Đã dừng dịch.'); }
    restart() { if (this.job) this.job.stop('Đang áp dụng thay đổi…', true); }
    full(video) {
      if (stage) return stage.close();
      const v = video || (this.job && this.job.video) || bestVideo();
      if (!v) return this.say('Chưa thấy video. Hãy phát video trước.');
      v.setAttribute('playsinline', '');
      new Stage(v, { menu: () => this.onmenu(), change: (open) => { pinFrame(open); this.onchange(); } });
    }
    // Dang dich ma trang (hoac nut cua iPhone) mo toan man hinh thi dung man hinh rieng de con phu de
    watch() {
      const mine = (v) => cfg.full && this.busy && v && v.tagName === 'VIDEO';
      document.addEventListener(KEY + ':full', (e) => { const v = e.composedPath()[0]; if (mine(v)) { e.preventDefault(); if (!stage) setTimeout(() => { if (!stage) this.full(v); }, 0); } }, true);
      document.addEventListener(KEY + ':exit', (e) => { if (stage) { e.preventDefault(); stage.close(); } }, true);
      document.addEventListener('webkitbeginfullscreen', (e) => {
        const v = e.target;
        if (!mine(v)) return;
        const played = !v.paused;
        let tries = 0;
        const out = setInterval(() => {
          if (!v.webkitDisplayingFullscreen) { clearInterval(out); if (!stage) this.full(v);
            // iPhone thuong tam dung video luc thoat, co khi tre mot chut
            if (played) for (const ms of [0, 350, 900]) setTimeout(() => { if (v.paused) v.play().catch(() => {}); }, ms);
            return;
          }
          if (++tries > 12) return clearInterval(out);   // khong thoat duoc: van con phu de goc cua may
          if (tries % 3 === 1) try { v.webkitExitFullscreen(); } catch (err) { /* thu lai */ }
        }, 250);
      }, true);
    }
  }

  // ---------------------------------------------------------------- noi cac khung: nut Dich nam o trang chinh, dieu khien ca video trong iframe
  const LINK = 'dich-video-link';
  const isTop = window.self === window.top;
  // Trang web va quang cao cung gui duoc postMessage, nen moi tin deu ky bang khoa nam trong kho cua Userscripts (trang khong doc duoc).
  // Moi tin co ma khung gui, so thu tu va gio gui de khong dung lai tin cu.
  const link = {
    key: '', me: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), n: 0, seen: new Map(), at: 0,
    async load() {   // chi trang chinh tao khoa, iframe cho co khoa roi dung
      this.at = Date.now();
      try {
        let k = await GM.getValue('link', '');
        if (!/^[0-9a-f]{64}$/.test(k)) { k = ''; if (isTop) { k = randHex(32); await GM.setValue('link', k); } }
        this.key = k;
      } catch (e) { /* khong co kho: khong noi cac khung voi nhau */ }
    },
    sign(body) { return sha256(this.key + '2' + sha256(this.key + '1' + body)); },
    pack(m) { const body = JSON.stringify({ ...m, me: this.me, n: ++this.n, at: Date.now() }); return { type: LINK, body, sign: this.sign(body) }; },
    open(d) {
      if (!this.key || typeof d.body !== 'string' || d.body.length > 4000) return null;
      if (this.sign(d.body) !== d.sign) { if (Date.now() - this.at > 3000) this.load(); return null; }   // khoa co the vua duoc tab khac tao lai
      const m = JSON.parse(d.body);
      if (Math.abs(Date.now() - m.at) > 10000 || m.n <= (this.seen.get(m.me) || 0)) return null;
      this.seen.set(m.me, m.n);
      return m;
    },
  };
  const send = (w, m) => { if (link.key) try { w.postMessage(link.pack(m), '*'); } catch (e) { /* khung da dong */ } };
  // Iframe chua video cung phai duoc ghim kin man hinh, lan luot tu trong ra ngoai
  function pinFrame(open) { if (!isTop) send(window.parent, { cmd: 'pin', open }); }
  let framePin = null, frameFit = null, frameEye = 0;
  function onPin(source, open) {
    clearInterval(frameEye);
    if (framePin) { window.removeEventListener('resize', frameFit); framePin.e.removeEventListener('load', frameGone); framePin.release(); framePin = null; }
    if (open) {
      const find = (root) => { for (const f of root.querySelectorAll('iframe')) if (f.contentWindow === source) return f; return null; };
      const f = find(document);
      if (!f) return;
      framePin = new Pin(f);
      frameFit = () => framePin && framePin.put({ w: window.innerWidth, h: window.innerHeight, turned: false });
      frameFit(); window.addEventListener('resize', frameFit);
      // khung bi go hoac chuyen trang giua chung: tra trang ve nhu cu, khong de ket man hinh den
      f.addEventListener('load', frameGone);
      frameEye = setInterval(() => { if (!f.isConnected) frameGone(); else if (framePin.broken()) frameFit(); }, 500);
    }
    pinFrame(open);
  }
  function frameGone() { onPin(null, false); }
  class Hub {   // chi o trang chinh: gop video cua trang va cua cac iframe thanh mot
    constructor(local) { this.local = local; this.kids = new Map(); this.onchange = () => {}; this.onmenu = () => {}; local.onchange = () => this.onchange(); local.onmenu = () => this.onmenu(); }
    hear(source, s, me) {
      this.kids.set(source, { busy: !!s.busy, text: String(s.text || '').slice(0, 300), has: !!s.has, area: Number(s.area) || 0, playing: !!s.playing, full: !!s.full, me, at: Date.now() });
      this.onchange();
    }
    pick() {
      let best = { state: this.local.state(), source: null };
      const rank = (s) => (s.busy ? 1e12 : 0) + (s.has ? 1e9 : 0) + (s.playing ? 1e8 : 0) + Math.min(9e7, s.area);
      for (const [source, state] of this.kids) {
        if (Date.now() - state.at > 5000) { this.kids.delete(source); continue; }
        if (rank(state) > rank(best.state)) best = { state, source };
      }
      return best;
    }
    state() { return this.pick().state; }
    do(cmd) { const { source, state } = this.pick(); if (source) send(source, { cmd, to: state.me }); else this.local[cmd](); }
    start() { this.do('start'); } stop() { this.do('stop'); } restart() { this.do('restart'); } full() { this.do('full'); }
    config() { for (const [source, state] of this.kids) send(source, { cmd: 'config', to: state.me }); }
  }

  function bestVideo() {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect(), a = r.width * r.height;
      if (r.width >= 200 && r.height >= 100 && a > area && (v.currentSrc || v.src || v.srcObject)) { best = v; area = a; }
    }
    return best;
  }

  function buildUI(ctl) {
    const host = h('div', { css: 'all:initial', 'data-dv': 'ui' });
    const shadow = sealed(host);
    try { const s = new CSSStyleSheet(); s.replaceSync(CSS); shadow.adoptedStyleSheets = [s]; } catch (e) { /* dung <style> o duoi */ }
    if (!shadow.adoptedStyleSheets || !shadow.adoptedStyleSheets.length) shadow.appendChild(h('style', { text: CSS }));
    const root = h('div.root');
    shadow.appendChild(root);
    const sync = [];       // cap nhat cac o dieu khien theo cfg
    let saveTimer = 0;
    const change = (o) => {
      setCfg(o); lookRev++;
      clearTimeout(saveTimer); saveTimer = setTimeout(async () => { await saveCfg(); if (ctl.config) ctl.config(); }, 250);
      sync.forEach((f) => f()); refresh();
    };
    let view = 'pill', last = {};

    // ------------------------------ nut noi
    let picture = null;    // anh nguoi dung chon, ve bang canvas nen CSP cua trang khong chan duoc
    const iconNode = (size) => {
      if (picture) {
        const c = h('canvas', { width: 128, height: 128, css: `width:${size * 1.45}px;height:${size * 1.45}px;border-radius:50%` });
        c.getContext('2d').drawImage(picture, 0, 0, 128, 128);
        return c;
      }
      const m = /^svg:(\w+)$/.exec(cfg.icon);
      if (m && ICONS[m[1]]) return svg(m[1], Math.round(size));
      return cfg.icon ? h('span', { text: cfg.icon, css: `font-size:${size}px;line-height:1` }) : null;
    };
    const paint = (b, busy) => {
      const bg = busy ? cfg.active : cfg.color, z = cfg.size, s = b.style, fg = ink(bg);
      s.background = bg; s.color = fg; s.opacity = cfg.alpha;
      s.height = z + 'px'; s.minWidth = z + 'px'; s.fontSize = Math.round(z * 0.33) + 'px'; s.gap = Math.round(z * 0.14) + 'px';
      s.borderRadius = { round: z / 2, soft: z * 0.3, square: 6 }[cfg.shape] + 'px';
      s.boxShadow = (cfg.ring ? `0 0 0 2.5px ${fg === '#ffffff' ? '#ffffff' : '#1d1428'}, 0 0 0 4.5px ${fg === '#ffffff' ? 'rgba(29,20,40,.5)' : 'rgba(255,255,255,.75)'}, ` : '') + '0 6px 18px rgba(16,6,28,.4)';
      const text = cfg.label ? (busy ? 'Đang dịch' : cfg.label) : '';
      s.padding = text ? `0 ${Math.round(z * 0.34)}px 0 ${Math.round(z * 0.28)}px` : '0';
      b.classList.toggle('busy', !!busy && !picture);
      b.textContent = '';
      const icon = busy && !picture ? svg('voice', Math.round(z * 0.46)) : iconNode(Math.round(z * 0.46));
      if (icon) b.appendChild(icon);
      if (text || !icon) b.appendChild(h('span', { text: text || 'Dịch' }));
    };
    const pill = h('button.pill', { 'data-id': 'pill' });
    const loadPicture = async () => {
      picture = null;
      if (cfg.image) {
        try {
          const raw = atob(cfg.image), u = new Uint8Array(raw.length);
          for (let k = 0; k < raw.length; k++) u[k] = raw.charCodeAt(k);
          picture = await createImageBitmap(new Blob([u], { type: 'image/png' }));
        } catch (e) { cfg.image = ''; }
      }
      refresh();
    };

    // ------------------------------ the nhanh
    const iconBtn = (name, label, fn, cls) => { const b = h('button.ico' + (cls || ''), { 'aria-label': label, onclick: fn }, svg(name, 23)); return b; };
    const langPick = (label, codes, key) => {
      const now = h('b'), sel = h('select', { 'aria-label': label });
      for (const [c, n] of codes.map((c) => [c, langName(c)])) sel.appendChild(h('option', { value: c, text: n }));
      sel.onchange = () => {
        change({ [key]: sel.value });
        setTimeout(() => ctl.restart(), 400);   // doi cau hinh kip toi iframe
      };
      sync.push(() => { sel.value = cfg[key]; now.textContent = langName(cfg[key]); });
      return h('label.pick', {}, h('span', { text: label }), now, sel);
    };
    const langs = () => h('div.langs', {}, langPick('Video nói', ['auto', ...Object.values(MODELS).flat()], 'src'), svg('right', 18), langPick('Dịch sang', TARGETS, 'dst'));
    const note = h('p.note', { 'data-id': 'note', role: 'status', text: 'Phát video rồi bấm Bắt đầu dịch.' });
    const fill = h('i'), load = h('div.load', { hidden: true }, fill);
    const go = h('button.go', { 'data-id': 'go' });
    const cardBar = h('div.bar', {}, h('h2', { text: 'Dịch video' }),
      iconBtn('gear', 'Cài đặt', () => show('sheet'), '.gear'), iconBtn('down', 'Thu nhỏ', () => show('pill')));
    const wideBtn = h('button.wide', { 'data-id': 'full', hidden: true, onclick: () => { show('pill'); ctl.full(); } }, svg('expand', 20), h('span', { text: 'Toàn màn hình có phụ đề' }));
    const card = h('div.card', { role: 'dialog', 'aria-label': 'Dịch video', hidden: true }, cardBar, langs(), go, wideBtn, load, note);
    const say = (text) => {
      note.textContent = text;
      note.classList.toggle('bad', /^Lỗi|chưa dịch được/.test(text));
      const m = /[Tt]ải (?:mô hình|bộ dịch trên máy): (\d+)\/(\d+)/.exec(text);
      load.hidden = !m;
      if (m) fill.style.width = Math.min(100, 100 * m[1] / m[2]) + '%';
      if (view === 'card') place();
    };

    // ------------------------------ bang cai dat
    const screen = h('div.screen', { 'aria-hidden': 'true' }), subs = h('div.subs'), duo = h('div.duo');
    const demo = new CaptionBox(), demoA = h('span.demo'), demoB = h('span.demo');
    subs.appendChild(demo.box); duo.append(demoA, demoB); screen.append(subs, duo);
    const SAMPLE = [
      { text: 'Hoàng hôn ở đây đẹp hơn mọi tấm ảnh.', orig: 'The sunset here beats any photo.', start: 0, end: 3.2 },
      { text: 'Mình ngồi thêm một lát nữa nhé?', orig: 'Shall we stay a little longer?', start: 3.8, end: 6.4 },
    ];
    const body = h('div.body'), pages = {};
    const row = (...kids) => h('div.row', {}, ...kids);
    const slider = (label, key, min, max, step, unit) => {
      const out = h('output'), g = h('input', { type: 'range', min, max, step, 'aria-label': label });
      g.oninput = () => change({ [key]: Number(g.value) });
      sync.push(() => { g.value = cfg[key]; g.style.setProperty('--v', 100 * (cfg[key] - min) / (max - min) + '%'); out.textContent = unit(cfg[key]); });
      return row(h('div.line', {}, h('span', { text: label }), out), g);
    };
    const seg = (label, key, options) => {
      const box = h('div.seg' + (options.length > 3 ? '.many' : ''), { role: 'group', 'aria-label': label });
      for (const [v, n, css] of options) {
        const b = h('button', { text: n, css: css || '', onclick: () => change({ [key]: v }) });
        sync.push(() => b.setAttribute('aria-pressed', String(cfg[key] === v)));
        box.appendChild(b);
      }
      return row(h('div.line', {}, h('span', { text: label })), box);
    };
    const toggle = (label, hint, key) => {
      const b = h('button.line', { role: 'switch', onclick: () => change({ [key]: !cfg[key] }) }, h('span', { text: label }, hint && h('small', { text: hint })), h('span.switch'));
      sync.push(() => b.setAttribute('aria-checked', String(!!cfg[key])));
      return row(b);
    };
    let openPalette = null, visible = false;   // visible: bang cai dat da mo, luc do moi tai phong de xem mau
    const color = (label, hint, key) => {
      const chip = h('span.chip'), pal = h('div.palette', { hidden: true });
      const head = h('button.line', { 'aria-expanded': 'false', 'data-color': key }, h('span', { text: label }, hint && h('small', { text: hint })), chip);
      const flip = (on) => { pal.hidden = !on; head.setAttribute('aria-expanded', String(on)); };
      head.onclick = () => {
        const on = pal.hidden;
        if (openPalette) openPalette(false);
        flip(on); openPalette = on ? flip : null;
      };
      for (const c of SWATCHES) {
        const b = h('button.sw', { css: `background:${c};color:${ink(c)}`, 'aria-label': 'Màu ' + c, onclick: () => change({ [key]: c }) });
        sync.push(() => { b.textContent = ''; if (cfg[key].toLowerCase() === c) b.appendChild(svg('check', 20)); });
        pal.appendChild(b);
      }
      const any = h('input', { type: 'color', 'aria-label': 'Chọn màu khác' });
      any.oninput = () => change({ [key]: any.value });
      pal.appendChild(h('label.sw.any', {}, svg('plus', 20), any));
      sync.push(() => { chip.style.background = cfg[key]; any.value = cfg[key]; });
      return row(head, pal);
    };
    const actionRow = (label, hint, button) => row(h('div.line', {}, h('span', { text: label }, h('small', { text: hint })), button));

    // -- the Phu de
    const KEYS = Object.keys(PLAIN);
    const sameLook = (o) => KEYS.every((k) => cfg[k] === o[k]);
    // bo suu tap: hang nhom o tren, luoi o ben duoi
    const gallery = (label, groups, first, fill) => {
      const chips = h('div.chips', { role: 'group', 'aria-label': label }), grid = h('div.gal');
      let now = '';
      const open = (g) => {
        now = g; grid.textContent = '';
        for (const b of chips.children) b.setAttribute('aria-pressed', String(b.textContent === g));
        grid.append(...fill(g));
      };
      for (const g of groups) chips.appendChild(h('button', { text: g, onclick: () => open(g) }));
      return { chips, grid, open, again: () => { if (now) open(now); }, start: () => open(first()) };
    };
    const tile = (name, stageOf, on, fn) => {
      const b = h('button', { onclick: fn, 'data-look': name }, stageOf, h('span.cap', { text: name }));
      b.setAttribute('aria-pressed', String(on));
      return h('div.tile', {}, b);
    };
    const mark = (grid, test) => { for (const t of grid.children) { const b = t.firstChild; if (b.dataset.look) b.setAttribute('aria-pressed', String(test(b.dataset.look))); } };
    const sample = (o) => {
      const box = new CaptionBox({ ...o, subSize: 16 }), i = h('i');
      box.box.style.position = 'static'; box.box.style.maxWidth = '94%';
      box.set({ text: 'Xin chào bạn', orig: '', start: 0, end: 1 }, 1);
      box.paint(0.42);
      i.appendChild(box.box);
      return i;
    };
    const MINE = 'Của tôi';
    const looks = gallery('Nhóm kiểu', [...Object.keys(LOOKS), MINE],
      () => Object.keys(LOOKS).find((g) => Object.values(LOOKS[g]).some((o) => sameLook({ ...PLAIN, ...o }))) || (cfg.mine.some((m) => sameLook(m.o)) ? MINE : 'Phim'),
      (g) => {
        if (g !== MINE) return Object.entries(LOOKS[g]).map(([n, o]) => { const full = { ...PLAIN, ...o }; return tile(n, sample(full), sameLook(full), () => change(full)); });
        const list = cfg.mine.map((m, i) => {
          const t = tile(m.n, sample(m.o), sameLook(m.o), () => change(m.o));
          t.appendChild(h('button.del', { 'aria-label': 'Xoá ' + m.n, onclick: () => { change({ mine: cfg.mine.filter((x) => x !== m) }); looks.again(); } }, h('b', {}, svg('close', 15))));
          return t;
        });
        const kept = cfg.mine.some((m) => sameLook(m.o)), full = cfg.mine.length >= 12;
        const add = h('div.tile', {}, h('button', { 'data-id': 'save-look', onclick: () => {
          if (cfg.mine.some((m) => sameLook(m.o)) || cfg.mine.length >= 12) return;
          const used = cfg.mine.map((m) => m.n);
          let k = 1; while (used.includes('Kiểu ' + k)) k++;
          change({ mine: [...cfg.mine, { n: 'Kiểu ' + k, o: Object.fromEntries(KEYS.map((key) => [key, cfg[key]])) }] });
          looks.again();
        } }, h('i.add', {}, svg('plus', 26)), h('span.cap', { text: kept ? 'Đã lưu kiểu này' : full ? 'Đã đủ 12 kiểu' : 'Lưu kiểu đang dùng' })));
        return [add, ...list];
      });
    sync.push(() => {
      const mine = Object.fromEntries(cfg.mine.map((m) => [m.n, m.o]));
      if (looks.grid.querySelector('[data-id=save-look]')) looks.again(); else mark(looks.grid, (n) => { for (const g of Object.values(LOOKS)) if (g[n]) return sameLook({ ...PLAIN, ...g[n] }); return !!mine[n] && sameLook(mine[n]); });
    });
    const fontNames = Object.fromEntries(Object.entries(FONTS).map(([id, f]) => [f.n, id]));
    const fonts = gallery('Nhóm phông', [...new Set(Object.values(FONTS).map((f) => f.g))], () => fontOf(cfg.subFont).g, (g) => Object.entries(FONTS).filter(([, f]) => f.g === g).map(([id, f]) => {
      const i = h('i.plain', { text: 'Tiếng Việt' });
      i.style.fontFamily = fontCss(id); i.style.fontSize = Math.round(22 * (f.k || 1)) + 'px'; i.style.fontWeight = f.w || f.b ? 600 : 400;
      if (visible) needFont(id).catch(() => {});
      return tile(f.n, i, cfg.subFont === id, () => change({ subFont: id }));
    }));
    sync.push(() => mark(fonts.grid, (n) => fontNames[n] === cfg.subFont));
    const weightRow = seg('Độ dày', 'subWeight', [[400, 'Mảnh', 'font-weight:400'], [600, 'Vừa', 'font-weight:600'], [800, 'Đậm', 'font-weight:800']]);
    const edgeRow = color('Màu viền', 'Dùng cho bóng, viền và phát sáng', 'subEdgeColor');
    sync.push(() => { const f = fontOf(cfg.subFont); weightRow.hidden = !(f.w || f.b); edgeRow.hidden = cfg.subEdge === 'none'; });
    const upper = h('button.line', { role: 'switch', onclick: () => change({ subCase: cfg.subCase === 'upper' ? 'none' : 'upper' }) }, h('span', { text: 'Viết hoa toàn bộ' }), h('span.switch'));
    sync.push(() => upper.setAttribute('aria-checked', String(cfg.subCase === 'upper')));
    pages.subs = h('div', {}, h('h3', { text: 'Kiểu dựng sẵn' }), looks.chips, looks.grid,
      h('h3', { text: 'Phông chữ' }), fonts.chips, fonts.grid, weightRow,
      slider('Cỡ chữ', 'subSize', 12, 36, 1, (v) => v + ' px'),
      row(upper),
      h('h3', { text: 'Chữ theo lời nói' }),
      seg('Hiệu ứng', 'subMode', [['fill', 'Chạy dần'], ['word', 'Từng chữ'], ['box', 'Ô màu'], ['pop', 'Nảy chữ'], ['reveal', 'Hiện dần'], ['off', 'Tắt']]),
      color('Chữ đang nói tới', 'Đổi màu theo giọng nói trong video', 'subNow'),
      color('Chữ dịch', null, 'subColor'),
      toggle('Hiện cả câu gốc', null, 'dual'),
      color('Câu gốc', null, 'subOrig'),
      h('h3', { text: 'Viền chữ' }),
      seg('Kiểu viền', 'subEdge', [['none', 'Không'], ['shadow', 'Đổ bóng'], ['outline', 'Viền mảnh'], ['thick', 'Viền dày'], ['glow', 'Phát sáng'], ['block', 'Khối 3D']]),
      edgeRow,
      h('h3', { text: 'Nền và vị trí' }),
      seg('Kiểu nền', 'subBack', [['box', 'Cả khối'], ['line', 'Từng dòng'], ['glass', 'Kính mờ']]),
      color('Màu nền', null, 'subBg'),
      slider('Độ đậm của nền', 'subBgA', 0, 1, 0.02, (v) => (v ? Math.round(v * 100) + '%' : 'Không nền')),
      slider('Bo góc nền', 'subRadius', 0, 24, 1, (v) => v + ' px'),
      slider('Vị trí trên video', 'subPos', 0, 100, 2, (v) => (v <= 4 ? 'Sát dưới' : v >= 96 ? 'Sát trên' : v + '%')),
      slider('Bề ngang tối đa', 'subWidth', 50, 100, 2, (v) => v + '%'));

    // -- the Nut noi
    const icons = h('div.icons');
    for (const c of ['svg:translate', 'svg:captions', 'svg:voice', 'svg:bubble', 'svg:globe', '💬', '🎬', '🎧', '⭐', '🐱', '🚀']) {
      const m = /^svg:(\w+)$/.exec(c);
      const b = h('button', { 'aria-label': 'Icon ' + (m ? m[1] : c), onclick: () => { picture = null; change({ icon: c, image: '' }); } }, m ? svg(m[1], 24) : document.createTextNode(c));
      sync.push(() => b.setAttribute('aria-pressed', String(!cfg.image && cfg.icon === c)));
      icons.appendChild(b);
    }
    const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Chọn ảnh làm icon' });
    const photo = h('label', {}, svg('image', 24), file);
    sync.push(() => photo.setAttribute('aria-pressed', String(!!cfg.image)));
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      try {
        const m = await createImageBitmap(f), n = Math.min(m.width, m.height), c = h('canvas', { width: 128, height: 128 });
        c.getContext('2d').drawImage(m, (m.width - n) / 2, (m.height - n) / 2, n, n, 0, 0, 128, 128);
        change({ image: c.toDataURL('image/png').split(',')[1] });
        await loadPicture();
      } catch (e) { iconHint.textContent = 'Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.'; }
      file.value = '';
    };
    icons.appendChild(photo);
    const iconHint = h('small', { text: 'Ô cuối để lấy ảnh trong máy' });
    const field = (label, key, max, hint) => {
      const t = h('input.text', { type: 'text', maxLength: max, placeholder: hint, 'aria-label': label });
      t.oninput = () => { if (key === 'icon') picture = null; change({ [key]: t.value.trim(), ...(key === 'icon' ? { image: '' } : {}) }); };
      sync.push(() => { if (shadow.activeElement !== t) t.value = /^svg:/.test(cfg[key]) ? '' : cfg[key]; });
      return row(h('div.line', {}, h('span', { text: label })), t);
    };
    pages.pill = h('div', {}, h('h3', { text: 'Icon' }),
      row(h('div.line', {}, h('span', { text: 'Chọn icon' }, iconHint)), icons),
      field('Icon tự nhập', 'icon', 12, 'Dán một emoji hoặc ký tự'),
      field('Chữ trên nút', 'label', 16, 'Để trống thì chỉ hiện icon'),
      h('h3', { text: 'Hình dáng' }),
      seg('Kiểu góc', 'shape', [['round', 'Tròn'], ['soft', 'Bo mềm'], ['square', 'Vuông']]),
      slider('Kích thước', 'size', 36, 84, 2, (v) => v + ' px'),
      slider('Độ rõ', 'alpha', 0.3, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      toggle('Viền nổi', 'Giúp dễ thấy trên mọi nền', 'ring'),
      h('h3', { text: 'Màu nút' }),
      color('Lúc chờ', null, 'color'),
      color('Lúc đang dịch', null, 'active'));

    // -- the Chung
    const ver = h('small'), check = h('button.act', { text: 'Kiểm tra' });
    const verText = () => { ver.textContent = `Phiên bản ${updater ? updater.running : 'cài tay'} `; };
    verText();
    let reload = false;
    check.onclick = async () => {
      if (reload) return location.reload();
      check.disabled = true; check.textContent = 'Đang xem…';
      try {
        const r = await updater.check(true);
        if (r.updated) { reload = true; ver.textContent = `Đã tải bản ${r.version}. Tải lại trang để dùng.`; check.classList.add('hot'); } else {
          ver.textContent = r.bad ? `Bản ${r.bad} bị lỗi nên vẫn giữ bản ${updater.running}.` : `Phiên bản ${updater.running} là mới nhất.`;
          setTimeout(verText, 5000);
        }
      } catch (e) { ver.textContent = 'Lỗi: ' + e.message; setTimeout(verText, 7000); }
      check.disabled = false; check.textContent = reload ? 'Tải lại' : 'Kiểm tra';
    };
    const resetBtn = (keys) => h('button.act', { text: 'Đặt lại', onclick: () => {
      if (keys === LOOK) picture = null;
      change({ ...keys });
    } });
    const viaHint = h('small'), viaRow = seg('Nơi dịch', 'via', [['google', 'Google'], ['device', 'Ưu tiên máy'], ['auto', 'Tự động']]);
    viaRow.firstChild.firstChild.appendChild(viaHint);
    let viaNow = null;
    sync.push(() => {
      const miss = !offlinePair(cfg.src === 'auto' ? 'en' : cfg.src, cfg.dst);
      viaHint.textContent = {
        google: 'Tự nhiên nhất, chữ được gửi tới Google',
        device: miss ? 'Ngôn ngữ đang chọn chưa dịch trên máy được, nên chữ được gửi tới Google' : 'Anh → Việt không gửi gì đi, lần đầu tải 27 MB. Tiếng khác dùng Google',
        auto: miss ? 'Dùng Google. Dịch trên máy hiện chỉ có Anh → Việt' : 'Dùng Google, bị từ chối thì dịch trên máy',
      }[cfg.via];
      if (viaNow !== null && viaNow !== cfg.via) setTimeout(() => ctl.restart(), 400);
      viaNow = cfg.via;
    });
    pages.more = h('div', {}, h('h3', { text: 'Ngôn ngữ' }), h('div', { css: 'padding:8px 0 4px' }, langs()),
      h('h3', { text: 'Cách dịch' }), viaRow,
      h('h3', { text: 'Toàn màn hình' }),
      toggle('Dùng màn hình riêng khi đang dịch', 'Để phụ đề và màu chữ vẫn hiện trên video', 'full'),
      h('h3', { text: 'Cập nhật' }),
      row(h('div.line', {}, h('span', { text: 'Translate iPhone' }, ver), updater && check)),
      h('h3', { text: 'Mặc định' }),
      actionRow('Phụ đề', 'Trả màu, cỡ và vị trí về ban đầu', resetBtn(SUBS)),
      actionRow('Nút nổi', 'Trả icon, màu và kích thước về ban đầu', resetBtn(LOOK)),
      h('h3', { text: 'Dữ liệu' }),
      row(h('small', { css: 'display:block;font-size:14px;color:var(--mo)', text: 'Giọng nói được nhận dạng ngay trên iPhone. Phần chữ được gửi tới Google Dịch, trừ khi dịch Anh → Việt với lựa chọn Ưu tiên máy. Tắt màn hình riêng thì khi phóng to, iPhone tự quyết định cách hiện phụ đề.' })));

    const tabs = h('div.tabs', { role: 'tablist' });
    const turn = (k) => {
      for (const n in pages) pages[n].hidden = n !== k;
      for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === k));
      subs.hidden = k === 'pill'; duo.hidden = k !== 'pill'; body.scrollTop = 0;
    };
    for (const [k, n] of [['subs', 'Phụ đề'], ['pill', 'Nút nổi'], ['more', 'Chung']]) {
      tabs.appendChild(h('button', { text: n, role: 'tab', 'data-tab': k, onclick: () => turn(k) }));
      body.appendChild(pages[k]);
    }
    const sheetBar = h('div.bar', {}, h('h2', { text: 'Cài đặt' }), h('button.done', { text: 'Xong', onclick: () => show('pill') }));
    const sheet = h('div.sheet', { role: 'dialog', 'aria-label': 'Cài đặt dịch video', hidden: true }, sheetBar, screen, tabs, body);
    turn('subs');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let demoRev = -1;
    const play = () => {   // cau mau chay trong khung xem truoc
      if (view !== 'sheet') return;
      const t = still ? 1.9 : (performance.now() / 1000) % 7, item = SAMPLE.find((s) => t >= s.start && t < s.end + 0.5) || null;
      if (item !== demo.item) demo.set(item, 1); else if (demoRev !== lookRev) demo.style(1);
      demoRev = lookRev;
      if (item) { demo.layout(0, 0, screen.clientWidth, screen.clientHeight, 1); demo.paint(t); }
      requestAnimationFrame(play);
    };

    // ------------------------------ vi tri va chuyen man
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const size = () => { const v = window.visualViewport; return v && v.scale === 1 ? [v.width, v.height] : [window.innerWidth, window.innerHeight]; };
    const room = (e) => { const [w, k] = size(); return [Math.max(1, w - e.offsetWidth - 20), Math.max(1, k - e.offsetHeight - 20)]; };
    const place = () => {
      const [W, H] = size();
      root.style.width = W + 'px'; root.style.height = H + 'px';
      const e = view === 'card' ? card : pill;
      if (view === 'sheet') return;
      const [w, k] = room(e);
      e.style.left = 10 + clamp(cfg.x) * w + 'px'; e.style.top = 10 + clamp(cfg.y) * k + 'px';
      card.style.setProperty('--ox', cfg.x * 100 + '%'); card.style.setProperty('--oy', cfg.y * 100 + '%');
    };
    const show = (v) => {
      view = v;
      pill.style.display = v === 'pill' ? '' : 'none'; card.hidden = v !== 'card'; sheet.hidden = v !== 'sheet';
      sheet.style.transform = '';
      clearTimeout(veilTimer);
      if (v !== 'pill') veil.hidden = false; else if (!veil.hidden) veilTimer = setTimeout(() => { veil.hidden = true; }, 400);
      if (openPalette) { openPalette(false); openPalette = null; }
      place();
      if (v === 'sheet') { renew(); visible = true; looks.start(); fonts.start(); demo.set(null); play(); }
    };
    // tab khac co the vua doi cai dat: lay ve truoc khi hien
    const renew = async () => {
      const before = JSON.stringify(cfg), image = cfg.image;
      await loadCfg();
      if (JSON.stringify(cfg) === before) return;
      lookRev++; sync.forEach((f) => f());
      if (cfg.image !== image) loadPicture(); else refresh();
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) renew(); });
    const refresh = () => {
      const s = ctl.state(), busy = s.busy;
      paint(pill, busy); paint(demoA, false); paint(demoB, true);
      pill.setAttribute('aria-label', busy ? 'Đang dịch, mở bảng điều khiển' : 'Dịch');
      go.textContent = busy ? 'Dừng dịch' : 'Bắt đầu dịch'; go.classList.toggle('on', busy);
      wideBtn.hidden = !busy || s.full;
      place();
    };
    // trang thai phien dich doi: chi ve lai phan can thiet
    const update = () => {
      const s = ctl.state();
      if (s.text !== last.text) say(s.text);
      if (s.busy !== last.busy || s.full !== last.full) refresh();
      if (last.busy && !s.busy && /^Lỗi/.test(s.text) && view === 'pill') show('card');
      last = s; seen();
    };
    // keo tha: di qua 6px moi tinh la keo, con lai la cham
    const draggable = (handle, box, tap) => {
      let d = null, skip = false;
      handle.addEventListener('pointerdown', (e) => {
        if (e.target.closest && handle !== pill && e.target.closest('button')) return;
        const b = box.getBoundingClientRect();
        d = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - b.left, dy: e.clientY - b.top, moved: false }; skip = false;
        try { handle.setPointerCapture(e.pointerId); } catch (err) { /* bo qua */ }
      });
      handle.addEventListener('pointermove', (e) => {
        if (!d || e.pointerId !== d.id) return;
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        d.moved = true;
        const [w, k] = room(box);
        setCfg({ x: clamp((e.clientX - d.dx - 10) / w), y: clamp((e.clientY - d.dy - 10) / k) });
        place();
      });
      const end = () => { if (d && d.moved) { skip = true; saveCfg(); } d = null; };
      handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
      handle.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
      if (tap) handle.addEventListener('click', () => { if (!skip) tap(); skip = false; });
    };
    draggable(pill, pill, () => show('card'));
    draggable(cardBar, card);
    // keo bang cai dat xuong de dong
    let pull = null;
    sheetBar.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; pull = e.clientY; try { sheetBar.setPointerCapture(e.pointerId); } catch (err) { /* bo qua */ } });
    sheetBar.addEventListener('pointermove', (e) => { if (pull !== null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - pull)}px)`; });
    const drop = (e) => { if (pull === null) return; const far = e.clientY - pull > 90; pull = null; if (far) show('pill'); else sheet.style.transform = ''; };
    sheetBar.addEventListener('pointerup', drop); sheetBar.addEventListener('pointercancel', drop);
    sheetBar.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('resize', place);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', place);

    // Cham ra ngoai: thu gon ngay luc dat ngon tay. Tam chan trong suot o lai them mot chut de cu cham do
    // khong lot xuong trang (vi du lam dung video).
    const veil = h('div.veil', { 'data-id': 'veil', hidden: true });
    let veilTimer = 0;
    veil.addEventListener('pointerdown', () => {
      if (view === 'pill') return;
      if (shadow.activeElement) shadow.activeElement.blur();
      show('pill');
    });
    veil.addEventListener('click', (e) => { e.preventDefault(); if (view === 'pill') { clearTimeout(veilTimer); veil.hidden = true; } });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && view !== 'pill') show('pill'); });

    // ------------------------------ dieu khien phien dich
    go.onclick = () => { if (ctl.state().busy) ctl.stop(); else ctl.start(); };
    ctl.onmenu = () => show('card');
    for (const t of ['click', 'touchstart', 'touchend', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress', 'input', 'change']) host.addEventListener(t, (e) => e.stopPropagation());
    root.append(veil, pill, card, sheet);
    document.documentElement.appendChild(host);
    sync.forEach((f) => f());
    show('pill'); refresh(); loadPicture();
    const seen = () => {
      const s = ctl.state(), d = s.busy || view !== 'pill' || s.has ? 'block' : 'none';
      if (root.style.display !== d) { root.style.display = d; place(); }
      pill.style.visibility = s.full ? 'hidden' : '';   // man hinh rieng da co nut Dich
    };
    ctl.onchange = update;
    update(); setInterval(update, 1500);
  }

  try { performance.setResourceTimingBufferSize(3000); } catch (e) { /* bo qua */ }
  // trang co CSP nonce: doi den khi the <script nonce> dau tien xuat hien roi thu lai
  if (!injectHook()) {
    let tries = 0;
    const eye = new MutationObserver(() => {
      const n = document.querySelector('script[nonce]');
      if (n || (tries < 1 && document.documentElement)) { tries++; if (injectHook() || tries > 40) eye.disconnect(); }
    });
    eye.observe(document, { childList: true, subtree: true });
    setTimeout(() => eye.disconnect(), 15000);
  }
  const local = new Local();
  let built = false, answered = false;
  const build = async (ctl) => { if (built) return; built = true; await loadCfg();
    // bao cho file ket noi biet ban nay chay duoc hay khong, de no quay ve ban truoc khi can
    try { buildUI(ctl); if (updater && updater.ready) updater.ready(); } catch (e) { console.error('[Dich video]', e); if (updater && updater.fail) updater.fail(e); }
  };
  const hub = isTop ? new Hub(local) : null;
  window.addEventListener('message', async (e) => {
    if (!e.data || e.data.type !== LINK || e.source === window || !e.source) return;
    e.stopImmediatePropagation();
    const m = link.open(e.data);
    if (!m) return;
    if (m.cmd === 'pin') return onPin(e.source, !!m.open);   // tu iframe con truc tiep
    if (isTop) {
      if (m.cmd === 'state' && m.state) { hub.hear(e.source, m.state, m.me); send(e.source, { cmd: 'ack', to: m.me }); build(hub); }
      if (m.cmd === 'menu') hub.onmenu();
      return;
    }
    if (e.source !== window.top || m.to !== link.me) return;
    if (m.cmd === 'ack') answered = true;
    else if (m.cmd === 'config') { await loadCfg(); lookRev++; } else if (['start', 'stop', 'restart', 'full'].includes(m.cmd)) { await loadCfg(); local[m.cmd](); }
  }, true);
  link.load();
  if (isTop) {
    const wait = () => { if (document.querySelector('video')) { clearInterval(timer); build(hub); } };
    const timer = setInterval(wait, 1000);
    wait();
  } else {
    // iframe: bao cho trang chinh. Neu trang chinh khong tra loi (script khong chay o do) thi tu hien nut trong khung nay
    let asked = 0;
    const tell = () => {
      const state = local.state();
      if (!state.has && !state.busy) return;
      if (!link.key) link.load();
      send(window.top, { cmd: 'state', state });
      if (!answered && ++asked === 5) build(local);
    };
    local.onchange = tell;
    local.onmenu = () => send(window.top, { cmd: 'menu' });
    loadCfg(); setInterval(tell, 1000);
  }
})();
// end of main.js
