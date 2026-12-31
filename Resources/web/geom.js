// Model geometriyasi: STL o'qish, burish, tahlil. Hammasi oddiy Float32Array (uchburchaklar ketma-ket).

export function stlOqi(buf) {
  const dv = new DataView(buf);
  const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  if (n > 0 && buf.byteLength >= 84 + n * 50) {
    const p = new Float32Array(n * 9);
    for (let i = 0, o = 96; i < n; i++, o += 50) for (let k = 0; k < 9; k++) p[i * 9 + k] = dv.getFloat32(o + k * 4, true);
    return tekshir(p);
  }
  const s = new TextDecoder().decode(buf), out = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  let m;
  while ((m = re.exec(s))) out.push(+m[1], +m[2], +m[3]);
  return tekshir(new Float32Array(out));
}

function tekshir(p) {
  if (p.length < 36 || p.length % 9) throw new Error('Faylda model yoʻq yoki u buzuq');
  for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) throw new Error('Model fayli buzuq');
  return p;
}

export function chegara(p) {
  const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = p[i + k];
    if (v < a[k]) a[k] = v;
    if (v > b[k]) b[k] = v;
  }
  return { min: a, max: b, olcham: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] };
}

// m: 3x3 matritsa (qator bo'yicha). Natija stol markaziga, z=0 ga qo'yiladi.
export function joyla(p, m, markaz = 130) {
  const o = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    o[i] = m[0] * x + m[1] * y + m[2] * z;
    o[i + 1] = m[3] * x + m[4] * y + m[5] * z;
    o[i + 2] = m[6] * x + m[7] * y + m[8] * z;
  }
  const c = chegara(o);
  const dx = markaz - (c.min[0] + c.max[0]) / 2, dy = markaz - (c.min[1] + c.max[1]) / 2, dz = -c.min[2];
  for (let i = 0; i < o.length; i += 3) { o[i] += dx; o[i + 1] += dy; o[i + 2] += dz; }
  return o;
}

export function normal(p, i) {
  const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2];
  const bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
  const l = Math.hypot(x, y, z);
  return l > 0 ? [x / l, y / l, z / l, l / 2] : [0, 0, 0, 0];
}

const OSILMA = Math.cos(30 * Math.PI / 180);

// d yo'nalishi pastga qaraganda: stolga tegadigan yuza, osilib turgan yuza, balandlik
function baho(p, N, d) {
  let max = -Infinity, min = Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const v = p[i] * d[0] + p[i + 1] * d[1] + p[i + 2] * d[2];
    if (v > max) max = v;
    if (v < min) min = v;
  }
  let tegish = 0, osilma = 0;
  for (let t = 0, i = 0; i < p.length; t += 4, i += 9) {
    const c = N[t] * d[0] + N[t + 1] * d[1] + N[t + 2] * d[2];
    if (c < OSILMA) continue;
    const h = max - ((p[i] + p[i + 3] + p[i + 6]) * d[0] + (p[i + 1] + p[i + 4] + p[i + 7]) * d[1] + (p[i + 2] + p[i + 5] + p[i + 8]) * d[2]) / 3;
    if (h < 0.06 && c > 0.999) tegish += N[t + 3];
    else if (h > 0.3) osilma += N[t + 3] * c;
  }
  return { tegish, osilma, balandlik: max - min };
}

function normallar(p) {
  const N = new Float32Array(p.length / 9 * 4);
  for (let i = 0, t = 0; i < p.length; i += 9, t += 4) N.set(normal(p, i), t);
  return N;
}

export const tahlil = (p) => baho(p, normallar(p), [0, 0, -1]);

const ball = (b) => b.tegish - 0.7 * b.osilma - 2 * b.balandlik;

// Eng yaxshi yotadigan tomon: katta tekis yuzalar ichidan tegishi ko'p, osilmasi kami
export function tekisTomon(p) {
  const N = normallar(p), g = new Map();
  for (let t = 0; t < N.length; t += 4) {
    if (!N[t + 3]) continue;
    const k = `${Math.round(N[t] * 50)},${Math.round(N[t + 1] * 50)},${Math.round(N[t + 2] * 50)}`;
    const e = g.get(k);
    if (!e) g.set(k, [N[t] * N[t + 3], N[t + 1] * N[t + 3], N[t + 2] * N[t + 3], N[t + 3]]);
    else { e[0] += N[t] * N[t + 3]; e[1] += N[t + 1] * N[t + 3]; e[2] += N[t + 2] * N[t + 3]; e[3] += N[t + 3]; }
  }
  const nomzod = [...g.values()].sort((a, b) => b[3] - a[3]).slice(0, 14)
    .map((e) => { const l = Math.hypot(e[0], e[1], e[2]) || 1; return [e[0] / l, e[1] / l, e[2] / l]; });
  const hozir = baho(p, N, [0, 0, -1]);
  let eng = null;
  for (const d of nomzod) {
    const b = baho(p, N, d);
    if (b.tegish > 1 && (!eng || ball(b) > ball(eng))) eng = { ...b, d };
  }
  // Fayllar odatda to'g'ri qo'yilgan bo'ladi: faqat hozir stolga deyarli tegmayotgan bo'lsa o'zi buradi
  const kerak = !!eng && eng.d[2] > -0.9999 && hozir.tegish < 0.15 * eng.tegish;
  return { eng, hozir, kerak };
}

export function stlYoz(p) {
  const n = p.length / 9, b = new ArrayBuffer(84 + n * 50), dv = new DataView(b);
  dv.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const N = normal(p, i * 9);
    for (let k = 0; k < 3; k++) dv.setFloat32(o + k * 4, N[k], true);
    for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, p[i * 9 + k], true);
  }
  return b;
}

// Yonma-yon uchburchaklar: har uchburchakning 3 qirrasi bo'yicha qo'shnisi (-1: yo'q)
export function qoshnilar(p) {
  const n = p.length / 9, uch = new Int32Array(n * 3), ix = new Map(), Q = new Int32Array(n * 3).fill(-1), qirra = new Map();
  for (let i = 0; i < n * 3; i++) {
    const k = `${Math.round(p[i * 3] * 1000)},${Math.round(p[i * 3 + 1] * 1000)},${Math.round(p[i * 3 + 2] * 1000)}`;
    let v = ix.get(k); if (v === undefined) { v = ix.size; ix.set(k, v); } uch[i] = v;
  }
  for (let i = 0; i < n * 3; i++) {
    const a = uch[i], b = uch[i % 3 === 2 ? i - 2 : i + 1]; if (a === b) continue;
    const k = a < b ? a * 67108864 + b : b * 67108864 + a, j = qirra.get(k);
    if (j === undefined) qirra.set(k, i); else { Q[i] = Math.floor(j / 3); Q[j] = Math.floor(i / 3); qirra.delete(k); }
  }
  return Q;
}

// boshi'dan yonma-yon tarqaladi. daraja berilsa, undan o'tkir qirrada to'xtaydi (yuza), berilmasa butun bo'lak
export function tarqat(p, Q, boshi, daraja) {
  const chek = daraja === undefined ? -2 : Math.cos(daraja * Math.PI / 180), kor = new Uint8Array(p.length / 9), nav = [boshi]; kor[boshi] = 1;
  for (let k = 0; k < nav.length; k++) {
    const i = nav[k], a = chek > -2 ? normal(p, i * 9) : null;
    for (let e = 0; e < 3; e++) {
      const j = Q[i * 3 + e]; if (j < 0 || kor[j]) continue;
      if (a) { const b = normal(p, j * 9); if (a[3] && b[3] && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < chek) continue; }
      kor[j] = 1; nav.push(j);
    }
  }
  return nav;
}

// ---------- Bo'yash uchun tanlash ----------
const YUZA_BURCHAK = 25, CHUQUR = 3;   // shu burchakdan o'tkir qirrada yuza tugaydi; yozuv va naqsh shundan (mm) chuqur yoki baland emas

// R yuzasi ichidagi yozuv va naqshlar: faqat shu yuza bilan o'ralgan, sayoz bo'laklar
function ichidagilar(p, Q, R) {
  const n = p.length / 9, belgi = new Uint8Array(n), chiq = []; for (const i of R) belgi[i] = 1;
  const quti = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const qosh = (b, a) => { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[a + k]); b[k + 3] = Math.max(b[k + 3], p[a + k]); } };
  const uz = (b) => Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  const rb = quti(); for (const i of R) for (let k = 0; k < 9; k += 3) qosh(rb, i * 9 + k);
  for (const r of R) for (let e = 0; e < 3; e++) {
    const s = Q[r * 3 + e]; if (s < 0 || belgi[s]) continue;
    const nav = [s], cb = quti(), chet = []; belgi[s] = 2;           // R'ga kirmasdan tarqaladi
    for (let k = 0; k < nav.length; k++) for (let j = 0; j < 3; j++) {
      const t = Q[nav[k] * 3 + j]; if (t < 0) continue;
      if (belgi[t] === 1) { const a = nav[k] * 9 + j * 3, b = nav[k] * 9 + ((j + 1) % 3) * 3; qosh(cb, a); qosh(cb, b); chet.push([p[a], p[a + 1], p[a + 2], normal(p, t * 9)]); } else if (!belgi[t]) { belgi[t] = 2; nav.push(t); }
    }
    if (uz(cb) > 0.9 * uz(rb)) continue;                             // yuzaning tashqi chegarasi: detalning qolgan qismi
    const qadam = Math.max(1, Math.floor(chet.length / 300)), nuq = chet.filter((_, k) => k % qadam === 0 && chet[k][3][3]);
    if (!nuq.length) continue;
    const chuqur = (a) => { let m = Infinity, d = 0; for (const c of nuq) { const x = p[a] - c[0], y = p[a + 1] - c[1], z = p[a + 2] - c[2], l = x * x + y * y + z * z; if (l < m) { m = l; d = Math.abs(x * c[3][0] + y * c[3][1] + z * c[3][2]); } } return d; };
    const ust = []; let sayoz = true;                                // ust: "O" harfining o'rtasidek, yuzaning o'zida yotgan orolchalar
    for (const t of nav) {
      const d = Math.max(chuqur(t * 9), chuqur(t * 9 + 3), chuqur(t * 9 + 6)); if (d > CHUQUR) { sayoz = false; break; }
      const a = normal(p, t * 9); ust.push(d < 0.05 && nuq.some((c) => a[0] * c[3][0] + a[1] * c[3][1] + a[2] * c[3][2] > 0.98));
    }
    if (sayoz) chiq.push({ hammasi: nav, naqsh: nav.filter((_, k) => !ust[k]) });
  }
  return chiq;
}

// Bosilgan joyga mos uchburchaklar. usul: 'yuza' (yozuvi bilan; harf bosilsa o'sha harf), 'yozuv' (yuzadagi hamma yozuv), 'butun' (butun bo'lak)
export function boyashTanla(p, Q, tri, usul) {
  if (usul === 'butun') return tarqat(p, Q, tri);
  const R = tarqat(p, Q, tri, YUZA_BURCHAK), ich = ichidagilar(p, Q, R);
  // Bosilgan joyning o'zi yozuv ichida bo'lishi mumkin: atrofidagi yuzalardan uni o'rab turganini qidiramiz
  const korildi = new Set(R); let chet = [R];
  for (let qadam = 0, soni = 0; qadam < 4 && soni < 24; qadam++) {
    const keyingi = [];
    for (const l of chet) for (const i of l) for (let e = 0; e < 3; e++) {
      const j = Q[i * 3 + e]; if (j < 0 || korildi.has(j) || soni >= 24) continue;
      const Y = tarqat(p, Q, j, YUZA_BURCHAK); for (const k of Y) korildi.add(k); keyingi.push(Y); soni++;
      const f = ichidagilar(p, Q, Y), bu = f.find((x) => x.naqsh.includes(tri));
      if (bu) return usul === 'yozuv' ? f.flatMap((x) => x.naqsh) : bu.naqsh;
    }
    chet = keyingi;
  }
  if (usul === 'yozuv') return ich.flatMap((x) => x.naqsh);
  return R.concat(...ich.map((x) => x.hammasi));
}
