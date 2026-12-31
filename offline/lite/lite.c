// Bo chay nhe cho mo hinh Firefox Translations (Marian transformer + SSRU, trong so int8 "intgemm8 alphas").
// Doc trong so truc tiep tu file mo hinh trong bo nho, khong sao chep. Bien dich: xem build.sh
#include <stdint.h>
#include <stddef.h>
#include <wasm_simd128.h>
#define EXPORT(n) __attribute__((export_name(#n)))
#define MAXT 256   // so token toi da cua mot cau
#define MAXL 8
typedef int8_t i8; typedef int16_t i16; typedef int32_t i32; typedef uint32_t u32; typedef uint64_t u64; typedef float f32;

extern unsigned char __heap_base;
static size_t top = 0;
static size_t pages(void) { return __builtin_wasm_memory_size(0) * 65536; }
EXPORT(alloc) void *alloc(size_t n) {
  if (!top) top = (size_t)&__heap_base;
  size_t p = (top + 63) & ~(size_t)63;
  top = p + n;
  if (top > pages() && __builtin_wasm_memory_grow(0, (top - pages() + 65535) >> 16) == (size_t)-1) return 0;
  return (void *)p;
}
void *memcpy(void *d, const void *s, size_t n) { __asm__ volatile("local.get %0\nlocal.get %1\nlocal.get %2\nmemory.copy 0, 0" :: "r"(d), "r"(s), "r"(n) : "memory"); return d; }
void *memset(void *d, int c, size_t n) { __asm__ volatile("local.get %0\nlocal.get %1\nlocal.get %2\nmemory.fill 0" :: "r"(d), "r"(c), "r"(n) : "memory"); return d; }

typedef struct { const i8 *w; const f32 *b; int in, out; f32 qa, scale; } Lin;   // w: [out][in]
typedef struct { const f32 *scale, *bias; } Norm;
typedef struct { Lin q, k, v, o; Norm n; } Att;
typedef struct { Lin a, b; Norm n; } Ffn;
typedef struct { Att att; Ffn ffn; } Enc;
typedef struct { Lin w, f; Norm n; Att ctx; Ffn ffn; } Dec;

static int D, H, F, nEnc, nDec, V;
static Enc enc[12]; static Dec dec[MAXL];
static const i8 *emb; static f32 embMul, outQa; static const f32 *outB, *pos;
static const u64 *lexOff; static const u32 *lexList; static u32 lexFirst, lexWords;
static f32 *X, *Q, *K, *Vv, *T1, *T2, *P, *cell, *CK, *CV, *step; static i16 *A16; static unsigned char *mark; static u32 *cand;

// ---- doc file mo hinh cua Marian
static const unsigned char *M; static u64 nItems; static const u64 *heads; static const char *names0; static const i32 *shapes0; static const unsigned char *data0;
static int eq(const char *a, const char *b) { while (*a && *a == *b) a++, b++; return *a == *b; }
static const unsigned char *item(const char *name, const i32 **shape) {
  const char *n = names0; const i32 *s = shapes0; const unsigned char *d = data0;
  for (u64 i = 0; i < nItems; i++) {
    const u64 *h = heads + i * 4;
    if (eq(n, name)) { if (shape) *shape = s; return d; }
    n += h[0]; s += h[2]; d += h[3];
  }
  return 0;
}
static int bad = 0;
static char nm[96];
static const char *name(const char *side, int l, const char *rest) {
  char *o = nm; const char *p = side;
  while (*p) *o++ = *p++;
  if (l >= 10) *o++ = '0' + l / 10;
  *o++ = '0' + l % 10; *o++ = '_';
  for (p = rest; *p;) *o++ = *p++;
  *o = 0; return nm;
}
static const f32 *fl(const char *side, int l, const char *rest) { const f32 *p = (const f32 *)item(name(side, l, rest), 0); if (!p) bad++; return p; }
static Lin lin(const char *side, int l, const char *w, const char *b, const char *qa) {
  Lin r = {0}; const i32 *s = 0;
  r.w = (const i8 *)item(name(side, l, w), &s);
  if (!r.w) { bad++; return r; }
  r.in = s[0]; r.out = s[1];
  f32 qb = *(const f32 *)(r.w + (size_t)r.in * r.out);
  r.b = b ? fl(side, l, b) : 0;
  const f32 *a = fl(side, l, qa);
  if (a) { r.qa = *a; r.scale = 1.0f / (r.qa * qb); }
  return r;
}
static Norm norm(const char *side, int l, const char *s, const char *b) { Norm n; n.scale = fl(side, l, s); n.bias = fl(side, l, b); return n; }
#define ATT(side, l, p) (Att){ lin(side, l, p "_Wq", p "_bq", p "_Wq_QuantMultA"), lin(side, l, p "_Wk", p "_bk", p "_Wk_QuantMultA"), \
  lin(side, l, p "_Wv", p "_bv", p "_Wv_QuantMultA"), lin(side, l, p "_Wo", p "_bo", p "_Wo_QuantMultA"), norm(side, l, p "_Wo_ln_scale", p "_Wo_ln_bias") }
#define FFN(side, l) (Ffn){ lin(side, l, "ffn_W1", "ffn_b1", "ffn_W1_QuantMultA"), lin(side, l, "ffn_W2", "ffn_b2", "ffn_W2_QuantMultA"), norm(side, l, "ffn_ffn_ln_scale", "ffn_ffn_ln_bias") }

// tra ve 0 neu xong, khac 0 la loi
EXPORT(setup) int setup(const unsigned char *model, const unsigned char *lex, const f32 *posTable, int heads_) {
  M = model; H = heads_; pos = posTable; bad = 0;
  const u64 *h = (const u64 *)M;
  if (h[0] != 1) return 1;
  nItems = h[1]; heads = h + 2;
  names0 = (const char *)(heads + nItems * 4);
  const char *n = names0; u64 dims = 0;
  for (u64 i = 0; i < nItems; i++) { n += heads[i * 4]; dims += heads[i * 4 + 2]; }
  shapes0 = (const i32 *)n;
  const unsigned char *p = (const unsigned char *)(shapes0 + dims);
  u64 pad; memcpy(&pad, p, 8); data0 = p + 8 + pad;
  const i32 *s = 0;
  emb = (const i8 *)item("Wemb", &s);
  if (!emb) return 2;
  V = s[0]; D = s[1];
  f32 q = *(const f32 *)(emb + (size_t)V * D); embMul = 1.0f / q;
  outB = (const f32 *)item("decoder_ff_logit_out_b", 0);
  const i8 *oq = (const i8 *)item("Wemb_QuantMultA", 0);
  if (!outB || !oq) return 3;
  outQa = oq[0] / *(const f32 *)(oq + 1);
  for (nEnc = 0; nEnc < 12 && item(name("encoder_l", nEnc + 1, "self_Wq"), 0); nEnc++) enc[nEnc] = (Enc){ ATT("encoder_l", nEnc + 1, "self"), FFN("encoder_l", nEnc + 1) };
  for (nDec = 0; nDec < MAXL && item(name("decoder_l", nDec + 1, "rnn_W"), 0); nDec++) {
    int l = nDec + 1;
    dec[nDec] = (Dec){ lin("decoder_l", l, "rnn_W", 0, "rnn_W_QuantMultA"), lin("decoder_l", l, "rnn_Wf", "rnn_bf", "rnn_Wf_QuantMultA"), norm("decoder_l", l, "rnn_ffn_ln_scale", "rnn_ffn_ln_bias"),
      ATT("decoder_l", l, "context"), FFN("decoder_l", l) };
  }
  if (!nEnc || !nDec || bad) return 100 + bad;
  F = enc[0].ffn.a.out;
  const u64 *x = (const u64 *)lex;   // magic, checksum, firstNum, bestNum, wordToOffsetSize, shortListsSize
  lexFirst = (u32)x[2]; lexWords = (u32)x[4]; lexOff = x + 6; lexList = (const u32 *)(lexOff + lexWords);
  size_t f = sizeof(f32);
  X = alloc(MAXT * D * f); Q = alloc(MAXT * D * f); K = alloc(MAXT * D * f); Vv = alloc(MAXT * D * f); T1 = alloc(MAXT * D * f);
  T2 = alloc(F * f); P = alloc((MAXT + 4) * f); cell = alloc(nDec * D * f); step = alloc(D * f);
  CK = alloc((size_t)nDec * MAXT * D * f); CV = alloc((size_t)nDec * MAXT * D * f);
  A16 = alloc((F > D ? F : D) * 2); mark = alloc(V); cand = alloc(V * 4);
  return cand ? 0 : 4;
}

// ---- phep tinh
static inline void quant(const f32 *x, int n, f32 q) {
  v128_t m = wasm_f32x4_splat(q), lo = wasm_i16x8_splat(-127), hi = wasm_i16x8_splat(127);
  for (int i = 0; i < n; i += 8) {
    v128_t a = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(x + i), m)));
    v128_t b = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(x + i + 4), m)));
    wasm_v128_store(A16 + i, wasm_i16x8_max(lo, wasm_i16x8_min(hi, wasm_i16x8_narrow_i32x4(a, b))));
  }
}
static inline v128_t hsum4(v128_t a, v128_t b, v128_t c, v128_t d) {
  v128_t ab = wasm_i32x4_add(wasm_i32x4_shuffle(a, b, 0, 1, 4, 5), wasm_i32x4_shuffle(a, b, 2, 3, 6, 7));
  v128_t cd = wasm_i32x4_add(wasm_i32x4_shuffle(c, d, 0, 1, 4, 5), wasm_i32x4_shuffle(c, d, 2, 3, 6, 7));
  return wasm_i32x4_add(wasm_i32x4_shuffle(ab, cd, 0, 2, 4, 6), wasm_i32x4_shuffle(ab, cd, 1, 3, 5, 7));
}
static inline v128_t dot4(const i8 *w0, const i8 *w1, const i8 *w2, const i8 *w3, int n) {
  v128_t s0 = wasm_i32x4_splat(0), s1 = s0, s2 = s0, s3 = s0;
  for (int i = 0; i < n; i += 8) {
    v128_t a = wasm_v128_load(A16 + i);
    s0 = wasm_i32x4_add(s0, wasm_i32x4_dot_i16x8(a, wasm_i16x8_load8x8(w0 + i)));
    s1 = wasm_i32x4_add(s1, wasm_i32x4_dot_i16x8(a, wasm_i16x8_load8x8(w1 + i)));
    s2 = wasm_i32x4_add(s2, wasm_i32x4_dot_i16x8(a, wasm_i16x8_load8x8(w2 + i)));
    s3 = wasm_i32x4_add(s3, wasm_i32x4_dot_i16x8(a, wasm_i16x8_load8x8(w3 + i)));
  }
  return hsum4(s0, s1, s2, s3);
}
static void affine(const Lin *l, const f32 *x, f32 *y) {
  quant(x, l->in, l->qa);
  v128_t sc = wasm_f32x4_splat(l->scale);
  for (int j = 0; j < l->out; j += 4) {
    const i8 *w = l->w + (size_t)j * l->in;
    v128_t r = wasm_f32x4_mul(wasm_f32x4_convert_i32x4(dot4(w, w + l->in, w + 2 * l->in, w + 3 * l->in, l->in)), sc);
    if (l->b) r = wasm_f32x4_add(r, wasm_v128_load(l->b + j));
    wasm_v128_store(y + j, r);
  }
}
static inline f32 sum4(v128_t s) { return wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3); }
// x = norm(x + y)
static void addNorm(f32 *x, const f32 *y, const Norm *n) {
  v128_t s = wasm_f32x4_splat(0);
  for (int i = 0; i < D; i += 4) { v128_t v = wasm_f32x4_add(wasm_v128_load(x + i), wasm_v128_load(y + i)); wasm_v128_store(x + i, v); s = wasm_f32x4_add(s, v); }
  v128_t m = wasm_f32x4_splat(sum4(s) / D); s = wasm_f32x4_splat(0);
  for (int i = 0; i < D; i += 4) { v128_t v = wasm_f32x4_sub(wasm_v128_load(x + i), m); s = wasm_f32x4_add(s, wasm_f32x4_mul(v, v)); }
  v128_t k = wasm_f32x4_splat(1.0f / __builtin_sqrtf(sum4(s) / D + 1e-9f));
  for (int i = 0; i < D; i += 4) {
    v128_t v = wasm_f32x4_mul(wasm_f32x4_sub(wasm_v128_load(x + i), m), k);
    wasm_v128_store(x + i, wasm_f32x4_add(wasm_f32x4_mul(v, wasm_v128_load(n->scale + i)), wasm_v128_load(n->bias + i)));
  }
}
static inline v128_t vexp(v128_t x) {
  x = wasm_f32x4_max(wasm_f32x4_splat(-87.0f), wasm_f32x4_min(wasm_f32x4_splat(87.0f), x));
  v128_t k = wasm_f32x4_nearest(wasm_f32x4_mul(x, wasm_f32x4_splat(1.44269504f)));
  v128_t r = wasm_f32x4_sub(wasm_f32x4_sub(x, wasm_f32x4_mul(k, wasm_f32x4_splat(0.693359375f))), wasm_f32x4_mul(k, wasm_f32x4_splat(-2.12194440e-4f)));
  v128_t p = wasm_f32x4_splat(1.9875691500e-4f);
  static const f32 c[] = { 1.3981999507e-3f, 8.3334519073e-3f, 4.1665795894e-2f, 1.6666665459e-1f, 5.0000001201e-1f, 1.0f, 1.0f };
  for (int i = 0; i < 7; i++) p = wasm_f32x4_add(wasm_f32x4_mul(p, r), wasm_f32x4_splat(c[i]));
  return wasm_f32x4_mul(p, wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(k), wasm_i32x4_splat(127)), 23));
}
// mot hang truy van q nhin vao n hang (k, v) -> o
static void attend(const f32 *q, const f32 *k, const f32 *v, int n, f32 *o) {
  int d = D / H; f32 sc = 1.0f / __builtin_sqrtf((f32)d);
  for (int h = 0; h < H; h++) {
    const f32 *qh = q + h * d; f32 mx = -1e30f;
    for (int t = 0; t < n; t++) {
      const f32 *kh = k + (size_t)t * D + h * d; v128_t s = wasm_f32x4_splat(0);
      for (int i = 0; i < d; i += 4) s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_v128_load(qh + i), wasm_v128_load(kh + i)));
      P[t] = sum4(s) * sc; if (P[t] > mx) mx = P[t];
    }
    f32 z = 0;
    for (int t = n; t & 3; t++) P[t] = -1e30f;
    for (int t = 0; t < n; t += 4) { v128_t e = vexp(wasm_f32x4_sub(wasm_v128_load(P + t), wasm_f32x4_splat(mx))); wasm_v128_store(P + t, e); }
    for (int t = 0; t < n; t++) z += P[t];
    f32 *oh = o + h * d; memset(oh, 0, d * sizeof(f32));
    for (int t = 0; t < n; t++) {
      const f32 *vh = v + (size_t)t * D + h * d; v128_t p = wasm_f32x4_splat(P[t] / z);
      for (int i = 0; i < d; i += 4) wasm_v128_store(oh + i, wasm_f32x4_add(wasm_v128_load(oh + i), wasm_f32x4_mul(p, wasm_v128_load(vh + i))));
    }
  }
}
static void ffn(const Ffn *f, f32 *x) {
  static f32 y[1024] __attribute__((aligned(16)));
  affine(&f->a, x, T2);
  v128_t z = wasm_f32x4_splat(0);
  for (int i = 0; i < F; i += 4) wasm_v128_store(T2 + i, wasm_f32x4_max(z, wasm_v128_load(T2 + i)));
  affine(&f->b, T2, y); addNorm(x, y, &f->n);
}
static void embed(int id, int p, f32 *x) {   // id < 0: chua co tu nao
  v128_t m = wasm_f32x4_splat(id < 0 ? 0 : embMul * __builtin_sqrtf((f32)D));
  const i8 *e = emb + (size_t)(id < 0 ? 0 : id) * D; const f32 *s = pos + (size_t)p * D;
  for (int i = 0; i < D; i += 8) {
    v128_t w = wasm_i16x8_load8x8(e + i);
    wasm_v128_store(x + i, wasm_f32x4_add(wasm_f32x4_mul(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(w)), m), wasm_v128_load(s + i)));
    wasm_v128_store(x + i + 4, wasm_f32x4_add(wasm_f32x4_mul(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(w)), m), wasm_v128_load(s + i + 4)));
  }
}
// src: ma tu, da kem ky hieu het cau. Tra ve so tu dich duoc.
EXPORT(translate) int translate(const u32 *src, int n, u32 *out, int maxOut) {
  if (n > MAXT) n = MAXT;
  if (maxOut > MAXT) maxOut = MAXT;
  static f32 y[1024] __attribute__((aligned(16)));
  for (int t = 0; t < n; t++) embed(src[t], t, X + t * D);
  for (int l = 0; l < nEnc; l++) {
    Enc *e = enc + l;
    for (int t = 0; t < n; t++) { affine(&e->att.q, X + t * D, Q + t * D); affine(&e->att.k, X + t * D, K + t * D); affine(&e->att.v, X + t * D, Vv + t * D); }
    for (int t = 0; t < n; t++) attend(Q + t * D, K, Vv, n, T1 + t * D);
    for (int t = 0; t < n; t++) { affine(&e->att.o, T1 + t * D, y); addNorm(X + t * D, y, &e->att.n); ffn(&e->ffn, X + t * D); }
  }
  for (int l = 0; l < nDec; l++) for (int t = 0; t < n; t++) {
    affine(&dec[l].ctx.k, X + t * D, CK + ((size_t)l * MAXT + t) * D); affine(&dec[l].ctx.v, X + t * D, CV + ((size_t)l * MAXT + t) * D);
  }
  // danh sach tu co the xuat hien
  memset(mark, 0, V);
  for (u32 i = 0; i < lexFirst; i++) mark[i] = 1;
  for (int t = 0; t < n; t++) { u32 w = src[t]; mark[w] = 1; if (w + 1 < lexWords) for (u64 i = lexOff[w]; i < lexOff[w + 1]; i++) mark[lexList[i]] = 1; }
  mark[1] = 0;   // <unk>
  int c = 0; for (int i = 0; i < V; i++) if (mark[i]) cand[c++] = i;
  int c4 = c; while (c4 & 3) cand[c4++] = cand[0];
  memset(cell, 0, (size_t)nDec * D * sizeof(f32));
  f32 osc = embMul / outQa; int prev = -1, m = 0;
  for (; m < maxOut; m++) {
    embed(prev, m, step);
    for (int l = 0; l < nDec; l++) {
      Dec *d = dec + l; f32 *cs = cell + l * D;
      affine(&d->w, step, y); affine(&d->f, step, T2);
      v128_t one = wasm_f32x4_splat(1), z = wasm_f32x4_splat(0);
      for (int i = 0; i < D; i += 4) {   // SSRU: c = f*c + (1-f)*x, h = relu(c)
        v128_t f = wasm_f32x4_div(one, wasm_f32x4_add(one, vexp(wasm_f32x4_neg(wasm_v128_load(T2 + i)))));
        v128_t v = wasm_f32x4_add(wasm_f32x4_mul(f, wasm_v128_load(cs + i)), wasm_f32x4_mul(wasm_f32x4_sub(one, f), wasm_v128_load(y + i)));
        wasm_v128_store(cs + i, v); wasm_v128_store(y + i, wasm_f32x4_max(z, v));
      }
      addNorm(step, y, &d->n);
      affine(&d->ctx.q, step, Q); attend(Q, CK + (size_t)l * MAXT * D, CV + (size_t)l * MAXT * D, n, T1); affine(&d->ctx.o, T1, y); addNorm(step, y, &d->ctx.n);
      ffn(&d->ffn, step);
    }
    quant(step, D, outQa);
    f32 best = -1e30f; int id = 0;
    for (int i = 0; i < c; i += 4) {
      v128_t s = wasm_f32x4_mul(wasm_f32x4_convert_i32x4(dot4(emb + (size_t)cand[i] * D, emb + (size_t)cand[i + 1] * D, emb + (size_t)cand[i + 2] * D, emb + (size_t)cand[i + 3] * D, D)), wasm_f32x4_splat(osc));
      f32 r[4]; wasm_v128_store(r, s);
      for (int j = 0; j < 4; j++) { f32 v = r[j] + outB[cand[i + j]]; if (v > best) best = v, id = cand[i + j]; }
    }
    if (id == 0) break;
    out[m] = id; prev = id;
  }
  return m;
}
