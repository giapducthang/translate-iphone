// version: 0.6.0
// Tang so o dong tren moi khi sua file nay: iPhone dua vao do de biet co ban moi.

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
    try { return new Intl.DisplayNames(['vi'], { type: 'language' }).of(l === 'no-Bokmål' ? 'nb' : l); } catch (e) { return l; }
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------------------------------------------------------- cai dat
  const LOOK = { icon: '文A', image: '', label: 'Dịch', color: '#ffd60a', active: '#30d158', size: 48, alpha: 1 };
  const cfg = { src: 'en', dst: 'vi', dual: false, x: 0.04, y: 0.8, ...LOOK };   // x, y: vi tri nut (0..1)
  const hasGM = typeof GM !== 'undefined' && GM;
  async function loadCfg() {
    try { Object.assign(cfg, JSON.parse((await GM.getValue('cfg', '{}')) || '{}')); } catch (e) { /* mac dinh */ }
    if (!modelOf(cfg.src)) cfg.src = 'en';
  }
  function saveCfg() { try { GM.setValue('cfg', JSON.stringify(cfg)); } catch (e) { /* bo qua */ } }

  // ---------------------------------------------------------------- mang
  // fetch cua trang truoc (co Referer, cookie); bi CORS / CSP chan thi qua GM.xmlHttpRequest
  const viaGM = new Set();
  function gmGet(url, headers, type) {
    return new Promise((ok, no) => {
      if (!hasGM || !GM.xmlHttpRequest) return no(new Error('không có GM.xmlHttpRequest'));
      GM.xmlHttpRequest({
        method: 'GET', url, headers: headers || {}, responseType: type, timeout: 60000,
        onload: (r) => (r.status >= 200 && r.status < 300
          ? ok({ status: r.status, body: r.response }) : no(new Error('HTTP ' + r.status))),
        onerror: () => no(new Error('lỗi mạng')), ontimeout: () => no(new Error('quá thời gian')),
      });
    });
  }
  async function get(url, type, range) {
    const host = new URL(url, location.href).host;
    const headers = range ? { Range: `bytes=${range[0]}-${range[1] - 1}` } : {};
    if (!viaGM.has(host)) {
      try {
        const r = await fetch(url, { headers });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        if (range && r.status === 200 && Number(r.headers.get('content-length')) > 3e8) throw new Error('máy chủ không cho tải từng phần');
        return { status: r.status, body: type === 'text' ? await r.text() : await r.arrayBuffer() };
      } catch (e) {
        if (!hasGM) throw e;
        const res = await gmRanges(url, type, range, headers);
        viaGM.add(host);
        return res;
      }
    }
    return gmRanges(url, type, range, headers);
  }
  // Userscripts chuyen du lieu nhi phan qua mang so, nen chia nho de do ton RAM
  async function gmRanges(url, type, range, headers) {
    if (!range || range[1] - range[0] <= GM_CHUNK) return gmGet(url, headers, type);
    const out = new Uint8Array(range[1] - range[0]);
    let n = 0;
    while (n < out.length) {
      const a = range[0] + n, b = Math.min(range[1], a + GM_CHUNK);
      const r = await gmGet(url, { Range: `bytes=${a}-${b - 1}` }, type);
      if (r.status !== 206) return r;
      const u = new Uint8Array(r.body);
      out.set(u, n); n += u.length;
      if (u.length < b - a) break;
    }
    return { status: 206, body: out.buffer.slice(0, n) };
  }
  const fetchBytes = async (url, range) => {
    const r = await get(url, 'arraybuffer', range);
    const u = new Uint8Array(r.body);
    return range && r.status === 200 ? u.subarray(range[0], range[1]) : u;
  };

  // File cua tinyasr: giu trong Cache Storage cua trang de lan sau khong tai lai
  async function asset(path, onProgress) {
    const url = BASE + path;
    let cache = null;
    try { cache = await caches.open('dich-video-tinyasr'); } catch (e) { /* khong co cache */ }
    let raw = null;
    try { const hit = cache && await cache.match(url); if (hit) raw = await hit.arrayBuffer(); } catch (e) { /* tai lai */ }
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
      }
      try { if (cache) await cache.put(url, new Response(raw.slice(0))); } catch (e) { /* het cho luu */ }
    }
    return raw;
  }

  // ---------------------------------------------------------------- nhan dang (chay trong Worker, hoac ngay tren trang)
  function engineMain(port) {
    let x, M = 0, F = 0;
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
    const gunzip = (raw) => {
      const b = new Uint8Array(raw);
      if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
      let p = 10;
      if (b[3] & 4) p += 2 + b[p] + b[p + 1] * 256;
      if (b[3] & 8) while (b[p++]);
      if (b[3] & 16) while (b[p++]);
      if (b[3] & 2) p += 2;
      const e = b.length, out = new Uint8Array((b[e - 4] | (b[e - 3] << 8) | (b[e - 2] << 16) | (b[e - 1] << 24)) >>> 0);
      let o = 0, hold = 0, n = 0, last = 0;
      const bits = (c) => { while (n < c) { hold |= b[p++] << n; n += 8; } const v = hold & ((1 << c) - 1); hold >>>= c; n -= c; return v; };
      const sym = (h) => {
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
    const cmd = {
      init(m) {
        const wasm = m.relaxed && WebAssembly.validate(m.relaxed) ? m.relaxed : m.wasm;
        x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { now: () => performance.now() / 1000 } }).exports;
        const a = put(gunzip(m.asr)), v = put(gunzip(m.vad)), err = x.tinyasr_alloc(256);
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
      const src = `(${engineMain})({ post: (m) => postMessage(m), on: (f) => { onmessage = (e) => f(e.data); } })`;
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
      if (!isHls(src)) { try { return await mp4Source(src); } catch (e) { errs.push(e.message); } }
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
  async function translate(lines, sl, tl) {
    if (baseLang(sl) === baseLang(tl) && !/^zh/.test(tl)) return lines;
    const out = await googleTranslate(lines, sl, tl);
    if (out.length === lines.length) return out;
    const one = [];
    for (const l of lines) one.push((await googleTranslate([l], sl, tl)).join(' '));
    return one;
  }

  // ---------------------------------------------------------------- tu -> cau phu de
  const joinWords = (ws) => ws.map((w, i) => (i && !w.join ? ' ' : '') + w.text).join('').replace(/\s+/g, ' ').trim();
  function toLines(words) {
    const out = [];
    let cur = [];
    const flush = () => { const text = joinWords(cur); if (text) out.push({ text, start: cur[0].start, end: cur[cur.length - 1].end }); cur = []; };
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
      this.track = trackFor(video); this.clear(0); this.track.mode = 'showing';
      this.run = null; this.runs = new Map(); this.runId = 0; this.gen = 0; this.busy = false; this.lateUntil = 0; this.sl = cfg.src;
    }
    clear(from) {
      const m = this.track.mode;
      if (m === 'disabled') this.track.mode = 'hidden';
      for (const c of [...(this.track.cues || [])]) if (c.endTime > from) this.track.removeCue(c);
      this.track.mode = m;
    }
    stop(text, changed) {
      if (!this.alive) return;
      this.alive = false;
      if (this.engine) this.engine.stop();
      this.clear(0); this.track.mode = 'disabled';
      this.onend(text || 'Đã dừng.', changed);
    }
    fail(e) { console.error('[Dich video]', e); this.stop('Lỗi: ' + ((e && e.message) || e)); }

    // items: {text, start, end, gen}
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
          tr = batch.map((b) => b.text); this.trErr = ' · chưa dịch được (' + e.message + '), đang hiện bản gốc';
        }
        if (!this.alive) break;
        batch.forEach((b, i) => { if (b.gen === undefined || b.gen === this.gen) this.show(b, tr[i] || b.text); });
      }
      this.sending = false;
    }
    show(b, text) {
      let { start, end } = b;
      end = Math.max(end + 0.3, start + 1.2);
      const now = this.video.currentTime;
      if (end < now + 0.8 && now - end < 10) {   // dich xong hoi tre: hien ngay bay gio thay vi bo mat cau
        start = Math.max(now, Math.min(this.lateUntil, now + 6)); end = start + Math.min(4, Math.max(1.8, text.length / 18));
        this.lateUntil = end;
      }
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
      const pick = ready || list.find((t) => baseLang(t.language) === baseLang(cfg.src)) || list[0];
      const old = pick.mode;
      pick.mode = 'hidden';
      for (let i = 0; i < 16 && !(pick.cues && pick.cues.length); i++) await sleep(250);
      if (!this.alive) return true;
      if (!(pick.cues && pick.cues.length)) { pick.mode = old; return false; }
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
        this.status((ready ? 'Dùng phụ đề có sẵn' : 'Đang dịch phụ đề có sẵn') + (this.trErr || ''));
        setTimeout(tick, 700);
      };
      tick();
      return true;
    }

    async loadEngine() {
      const model = modelOf(cfg.src);
      const mb = (n) => (n / 1048576).toFixed(0);
      const [wasm, relaxed, vad] = await Promise.all([asset('web/tinyasr.wasm'), asset('web/tinyasr-relaxed.wasm').catch(() => null), asset('models/silero_vad.onnx.gz')]);
      const asr = await asset(`models/${model}.tzf.gz`, (n, t) => this.alive && this.status(`Tải mô hình: ${mb(n)}${t ? '/' + mb(t) : ''} MB (chỉ lần đầu)`));
      if (!this.alive) return;
      this.status('Đang nạp mô hình…');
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
        this.push(toLines(m.words).map((l) => ({ text: l.text, start: l.start + run.start, end: l.end + run.start, gen: run.gen })));
      } else if (m.type === 'ack' && m.id === this.runId) this.busy = false;
    }
    check() {
      if (!this.alive) return false;
      if (!this.video.isConnected || this.video.currentSrc !== this.srcUrl || this.video.srcObject !== this.srcObj) { this.stop('Video đã đổi, đang chuyển sang video mới…', true); return false; }
      if (this.track.mode !== 'showing') this.track.mode = 'showing';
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
              if (run.fresh) { this.engine.send({ type: 'fstart', lang: cfg.src }); run.fresh = false; }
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
        this.status((waits > 20 && !got ? `${src.name}: đang chờ trang tải thêm video` : `${src.name}: đã nghe trước ${got} giây`) + (this.trErr || ''));
        await sleep(300);
      }
    }
  }

  // ---------------------------------------------------------------- giao dien (khong dung innerHTML / <style>: YouTube chan)
  function el(tag, css, props) { const e = document.createElement(tag); e.style.cssText = css || ''; Object.assign(e, props || {}); return e; }
  function bestVideo() {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect(), a = r.width * r.height;
      if (r.width >= 200 && r.height >= 100 && a > area && (v.currentSrc || v.src || v.srcObject)) { best = v; area = a; }
    }
    return best;
  }
  function buildUI() {
    const host = el('div', 'all:initial;position:fixed;left:0;top:0;z-index:2147483647;display:none');
    const root = host.attachShadow({ mode: 'open' });
    const font = 'font:16px -apple-system,system-ui,sans-serif;';
    const pillCss = font + 'font-weight:700;border:2px solid #111;display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.45);white-space:nowrap;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;';
    const pill = el('button', pillCss, { type: 'button' });
    const preview = el('button', pillCss, { type: 'button', tabIndex: -1 });
    let picture = null;   // anh nguoi dung chon, ve bang canvas nen CSP cua trang khong chan duoc
    const ink = (hex) => {   // chu den hay trang cho de doc tren mau nen
      const [r, g, b] = [1, 3, 5].map((k) => { const c = parseInt(hex.substr(k, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#111' : '#fff';
    };
    const paint = (b, busy) => {
      const bg = busy ? cfg.active : cfg.color, z = cfg.size, st = b.style;
      st.background = bg; st.color = ink(bg); st.opacity = cfg.alpha;
      st.height = z + 'px'; st.minWidth = z + 'px'; st.borderRadius = z / 2 + 'px'; st.fontSize = Math.round(z * 0.34) + 'px';
      const text = busy && cfg.label ? 'Đang dịch' : cfg.label;
      st.padding = text ? `0 ${Math.round(z * 0.32)}px` : '0';
      b.textContent = '';
      b.setAttribute('aria-label', busy ? 'Đang dịch' : 'Dịch');
      if (picture) {
        const d = Math.round(z * (text ? 0.6 : 0.82));
        const c = el('canvas', `width:${d}px;height:${d}px;border-radius:50%;pointer-events:none`, { width: 128, height: 128 });
        c.getContext('2d').drawImage(picture, 0, 0, 128, 128);
        b.appendChild(c);
      } else if (cfg.icon) b.appendChild(el('span', `font-size:${Math.round(z * 0.42)}px;line-height:1;pointer-events:none`, { textContent: cfg.icon }));
      if (text || (!picture && !cfg.icon)) b.appendChild(el('span', 'pointer-events:none', { textContent: text || '●' }));
    };
    const refresh = () => { paint(pill, !!job || follow > 0); paint(preview, false); place(); };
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
    const panel = el('div', font + 'display:none;width:272px;box-sizing:border-box;background:#111;color:#fff;border:2px solid #ffd60a;border-radius:16px;padding:0 14px 14px;overflow:auto');
    const grip = el('div', 'height:32px;display:flex;align-items:center;justify-content:center;touch-action:none;-webkit-user-select:none;user-select:none');
    grip.appendChild(el('div', 'width:48px;height:5px;border-radius:3px;background:#ffd60a'));
    panel.appendChild(grip);
    const selCss = font + 'width:100%;min-height:44px;margin:4px 0 10px;border-radius:10px;border:1px solid #555;background:#222;color:#fff;padding:0 10px';
    const main = el('div'), custom = el('div', 'display:none');
    const pick = (label, codes, key) => {
      const l = el('label', 'display:block;font-size:14px;color:#ccc', { textContent: label });
      const s = el('select', selCss);
      codes.map((c) => [c, langName(c)]).forEach(([c, n]) => s.appendChild(el('option', '', { value: c, textContent: n })));
      s.value = cfg[key];
      s.onchange = () => { cfg[key] = s.value; saveCfg(); if (job) { job.stop('Đã đổi ngôn ngữ. Bấm Bắt đầu lại.'); } };
      l.appendChild(s); main.appendChild(l);
    };
    pick('Tiếng trong video', Object.values(MODELS).flat(), 'src');
    pick('Dịch sang', TARGETS, 'dst');
    const dl = el('label', 'display:flex;align-items:center;gap:8px;min-height:44px;font-size:15px');
    const dual = el('input', 'width:20px;height:20px;margin:0', { type: 'checkbox', checked: cfg.dual });
    dual.onchange = () => { cfg.dual = dual.checked; saveCfg(); };
    dl.append(dual, document.createTextNode('Hiện cả câu gốc'));
    const row = el('div', 'display:flex;gap:8px;margin-top:6px');
    const btn = font + 'font-weight:600;flex:1;min-height:44px;border:0;border-radius:10px;';
    const go = el('button', btn + 'background:#ffd60a;color:#111', { textContent: 'Bắt đầu', type: 'button' });
    const hide = el('button', btn + 'background:#333;color:#fff', { textContent: 'Thu nhỏ', type: 'button' });
    row.append(go, hide);
    const note = el('div', 'font-size:14px;line-height:1.4;color:#ccc;margin-top:10px;overflow-wrap:anywhere', { textContent: 'Phát video rồi bấm Bắt đầu.' });
    const look = el('button', btn + 'width:100%;margin-top:8px;background:#333;color:#fff', { textContent: '🎨 Tuỳ chỉnh nút', type: 'button' });
    // phien ban + kiem tra cap nhat
    const ver = el('button', btn + 'width:100%;margin-top:8px;background:transparent;color:#ccc;font-size:14px;font-weight:400;text-decoration:underline', { type: 'button' });
    const verText = () => { ver.textContent = `Phiên bản ${updater ? updater.running : '?'} · Kiểm tra cập nhật`; };
    verText();
    let reload = false;
    ver.onclick = async () => {
      if (reload) return location.reload();
      ver.disabled = true; ver.textContent = 'Đang kiểm tra…';
      try {
        const r = await updater.check(true);
        if (r.updated) { reload = true; ver.textContent = `Đã tải bản ${r.version} · Chạm để tải lại trang`; ver.style.color = '#ffd60a'; }
        else { ver.textContent = r.bad ? `Bản ${r.bad} trên repo bị lỗi, giữ bản hiện tại` : `Đang là bản mới nhất (${updater.running})`; setTimeout(verText, 4000); }
      } catch (e) { ver.textContent = 'Lỗi: ' + e.message; setTimeout(verText, 6000); }
      ver.disabled = false;
    };
    main.append(dl, row, look);
    if (updater) main.append(ver);

    // ---- tuy chinh nut
    const cap = (t) => custom.appendChild(el('div', 'font-size:14px;color:#ccc;margin:12px 0 6px', { textContent: t }));
    const grid = () => custom.appendChild(el('div', 'display:grid;grid-template-columns:repeat(5,44px);justify-content:space-between;gap:6px 0'));
    const cell = font + 'position:relative;width:44px;height:44px;box-sizing:border-box;border:2px solid #666;border-radius:10px;padding:0;overflow:hidden;background:#222;color:#fff;';
    const inputCss = font + 'width:100%;box-sizing:border-box;min-height:44px;border-radius:10px;border:1px solid #555;background:#222;color:#fff;padding:0 12px';
    const sync = [];      // cap nhat o nhap khi khoi phuc mac dinh
    const change = (o) => { Object.assign(cfg, o); saveCfg(); sync.forEach((f) => f()); refresh(); };
    const stage = el('div', 'display:flex;align-items:center;justify-content:center;min-height:92px;border-radius:10px;background:linear-gradient(90deg,#fff 50%,#444 50%);overflow:hidden');
    stage.appendChild(preview); custom.appendChild(stage);

    const colors = (title, key, list) => {
      cap(title);
      const g = grid();
      for (const c of list) {
        const b = el('button', cell + `background:${c}`, { type: 'button' });
        b.setAttribute('aria-label', 'Màu ' + c);
        b.onclick = () => change({ [key]: c });
        sync.push(() => { b.style.borderColor = cfg[key] === c ? '#fff' : '#666'; b.style.borderWidth = cfg[key] === c ? '4px' : '2px'; });
        g.appendChild(b);
      }
      const box = el('label', cell + 'display:flex;align-items:center;justify-content:center;background:conic-gradient(red,#ff0,lime,cyan,blue,magenta,red)', { textContent: '＋' });
      const inp = el('input', 'position:absolute;inset:0;width:100%;height:100%;opacity:0', { type: 'color' });
      inp.setAttribute('aria-label', 'Chọn màu khác');
      inp.oninput = () => change({ [key]: inp.value });
      sync.push(() => { inp.value = cfg[key]; });
      box.appendChild(inp); g.appendChild(box);
    };
    colors('Màu nút', 'color', ['#ffd60a', '#ff9500', '#ff3b30', '#ff2d92', '#af52de', '#0a84ff', '#64d2ff', '#ffffff', '#111111']);
    colors('Màu khi đang dịch', 'active', ['#30d158', '#64d2ff', '#ff9500', '#ff2d92']);

    cap('Icon');
    const icons = grid();
    for (const c of ['文A', '💬', '🌐', '🎬', '🎧', '⭐', '🔥', '🐱', '🚀']) {
      const b = el('button', cell + 'font-size:20px', { type: 'button', textContent: c });
      b.onclick = () => { picture = null; change({ icon: c, image: '' }); };
      sync.push(() => { b.style.borderColor = !cfg.image && cfg.icon === c ? '#ffd60a' : '#666'; });
      icons.appendChild(b);
    }
    const photo = el('label', cell + 'display:flex;align-items:center;justify-content:center;font-size:14px', { textContent: 'Ảnh' });
    const file = el('input', 'position:absolute;inset:0;width:100%;height:100%;opacity:0', { type: 'file', accept: 'image/*' });
    file.setAttribute('aria-label', 'Chọn ảnh làm icon');
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      try {
        const m = await createImageBitmap(f), n = Math.min(m.width, m.height);
        const c = el('canvas', '', { width: 128, height: 128 });
        c.getContext('2d').drawImage(m, (m.width - n) / 2, (m.height - n) / 2, n, n, 0, 0, 128, 128);
        change({ image: c.toDataURL('image/png').split(',')[1] });
        await loadPicture();
      } catch (e) { note.textContent = 'Không đọc được ảnh này.'; }
      file.value = '';
    };
    sync.push(() => { photo.style.borderColor = cfg.image ? '#ffd60a' : '#666'; });
    photo.appendChild(file); icons.appendChild(photo);

    const textBox = (title, key, max, hint) => {
      cap(title);
      const t = el('input', inputCss, { type: 'text', maxLength: max, placeholder: hint });
      t.setAttribute('aria-label', title);
      t.oninput = () => { if (key === 'icon') { picture = null; cfg.image = ''; } change({ [key]: t.value.trim() }); };
      sync.push(() => { if (root.activeElement !== t) t.value = cfg[key]; });
      custom.appendChild(t);
    };
    textBox('Icon tự nhập (emoji hoặc ký tự)', 'icon', 12, 'Dán emoji vào đây');
    textBox('Chữ trên nút (để trống = chỉ icon)', 'label', 16, 'Không có chữ');
    const slider = (title, key, min, max, step) => {
      cap(title);
      const g = el('input', 'width:100%;height:44px;margin:0;accent-color:#ffd60a', { type: 'range', min, max, step });
      g.setAttribute('aria-label', title);
      g.oninput = () => change({ [key]: Number(g.value) });
      sync.push(() => { g.value = cfg[key]; });
      custom.appendChild(g);
    };
    slider('Kích thước', 'size', 36, 84, 2);
    slider('Độ đậm', 'alpha', 0.3, 1, 0.05);
    const row2 = el('div', 'display:flex;gap:8px;margin-top:10px');
    const reset = el('button', btn + 'background:#333;color:#fff', { textContent: 'Mặc định', type: 'button' });
    const done = el('button', btn + 'background:#ffd60a;color:#111', { textContent: 'Xong', type: 'button' });
    reset.onclick = () => { picture = null; change({ ...LOOK }); };
    row2.append(reset, done); custom.appendChild(row2);
    const view = (c) => { main.style.display = c ? 'none' : ''; note.style.display = c ? 'none' : ''; custom.style.display = c ? '' : 'none'; panel.scrollTop = 0; place(); };
    look.onclick = () => view(true);
    done.onclick = () => { view(false); open(false); };

    panel.append(main, custom, note);
    root.append(pill, panel);
    let job = null, follow = 0;
    // vi tri: ty le tren khoang trong con lai, nen xoay may hay mo bang van nam trong man hinh
    const room = () => {
      const b = host.getBoundingClientRect();
      return [Math.max(1, window.innerWidth - b.width - 16), Math.max(1, window.innerHeight - b.height - 16)];
    };
    const place = () => {
      panel.style.maxHeight = Math.max(160, window.innerHeight - 24) + 'px';   // 100vh cua Safari tinh ca thanh cong cu
      const [w, h] = room();
      host.style.left = 8 + Math.min(1, Math.max(0, cfg.x)) * w + 'px';
      host.style.top = 8 + Math.min(1, Math.max(0, cfg.y)) * h + 'px';
    };
    const open = (o) => { panel.style.display = o ? 'block' : 'none'; pill.style.display = o ? 'none' : 'inline-flex'; place(); };
    // keo tha: di qua 6px moi tinh la keo, con lai la cham
    const draggable = (h, tap) => {
      let d = null, skip = false;
      h.addEventListener('pointerdown', (e) => {
        const b = host.getBoundingClientRect();
        d = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - b.left, dy: e.clientY - b.top, moved: false };
        skip = false;
        try { h.setPointerCapture(e.pointerId); } catch (err) { /* bo qua */ }
      });
      h.addEventListener('pointermove', (e) => {
        if (!d || e.pointerId !== d.id) return;
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        d.moved = true;
        const [w, k] = room();
        cfg.x = Math.min(1, Math.max(0, (e.clientX - d.dx - 8) / w));
        cfg.y = Math.min(1, Math.max(0, (e.clientY - d.dy - 8) / k));
        place();
      });
      const end = () => { if (d && d.moved) { skip = true; saveCfg(); } d = null; };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
      h.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
      if (tap) h.addEventListener('click', () => { if (!skip) tap(); skip = false; });
    };
    draggable(pill, () => open(true));
    draggable(grip);
    window.addEventListener('resize', place);
    sync.forEach((f) => f());
    loadPicture();
    hide.onclick = () => open(false);
    const begin = (v) => {
      job = new Job(v, (s) => { note.textContent = s; }, (s, changed) => {
        job = null; note.textContent = s;
        if (changed) { follow = 30; setTimeout(chase, 1200); return; }
        go.textContent = 'Bắt đầu'; refresh();
        if (/^Lỗi/.test(s)) open(true);
      });
      go.textContent = 'Dừng'; refresh();
      job.start();
    };
    // het quang cao / sang video ke tiep: tu dich tiep
    const chase = () => {
      if (!follow || job) return;
      const v = bestVideo();
      if (v && v.readyState >= 1) { follow = 0; return begin(v); }
      if (--follow) return setTimeout(chase, 1000);
      go.textContent = 'Bắt đầu'; note.textContent = 'Video đã đổi. Bấm Bắt đầu để dịch tiếp.'; refresh();
    };
    go.onclick = () => {
      if (follow) { follow = 0; go.textContent = 'Bắt đầu'; note.textContent = 'Đã dừng.'; return refresh(); }
      if (job) return job.stop();
      const v = bestVideo();
      if (!v) { note.textContent = 'Chưa thấy video. Hãy phát video trước.'; return; }
      begin(v);
    };
    for (const t of ['click', 'touchstart', 'touchend', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress', 'input', 'change']) host.addEventListener(t, (e) => e.stopPropagation());
    document.documentElement.appendChild(host);
    const show = () => {
      const d = job || bestVideo() ? 'block' : 'none';
      if (host.style.display !== d) { host.style.display = d; place(); }
    };
    show(); setInterval(show, 1500);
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
  let built = false;
  const wait = async () => {
    if (built || !document.querySelector('video')) return;
    built = true; clearInterval(timer);
    await loadCfg(); buildUI();
  };
  const timer = setInterval(wait, 1000);
  wait();
})();
// end of main.js
