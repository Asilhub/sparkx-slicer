// Gcode'ni o'qish: qatlamlar ko'rinishi uchun kesmalar va tekshirish uchun haqiqiy qiymatlar.

export const TURLAR = [
  ['Tashqi devor', '#d5d8dc', /outer|external|overhang wall/i],
  ['Ichki devor', '#979da5', /inner wall|perimeter/i],
  ['Usti va tagi', '#5d7894', /surface|solid|bridge|ironing/i],
  ['Ichki toʻldirish', '#f0a030', /infill/i],
  ['Tayanch', '#5c9a72', /support/i],
  ['Yopishtiruvchi chet', '#7f7596', /brim|skirt/i],
  ['Rang tozalash ustuni', '#8a6d5a', /prime tower|wipe tower/i],
];
const turi = (s) => { const i = TURLAR.findIndex((t) => t[2].test(s)); return i < 0 ? 2 : i; };

class Yigich { // o'sib boradigan Float32Array
  constructor() { this.a = new Float32Array(1 << 18); this.n = 0; }
  qosh(...v) {
    if (this.n + v.length > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a.set(v, this.n); this.n += v.length;
  }
  ol() { return this.a.slice(0, this.n); }
}

export function gcodeOqi(s) {
  const seg = new Yigich();              // x1,y1,x2,y2, z,en,qalinlik,tur + 16 * uya
  let uya = 0, chiqindi = 0;            // hozirgi CFS uyasi; rang almashganda to'kilgan plastik, mm
  const minora = [Infinity, Infinity, -Infinity, -Infinity];
  const turlar = new Set(), qatlam = [];                     // har qatlam boshlangan kesma raqami
  const z_ = [], cfg = {};
  let x = 0, y = 0, z = 0, t = 2, h = 0.2, w = 0.42, nisbiy = false, boshlandi = false;
  const ch = [Infinity, Infinity, -Infinity, -Infinity];
  const buyruq = { start: '', uyalar: [], stol: [], soplo: [] };
  let i = 0;
  const son = (q, harf) => { const k = q.indexOf(harf); return k < 0 ? NaN : parseFloat(q.slice(k + 1)); };
  const chiz = (x2, y2) => {
    turlar.add(t); seg.qosh(x, y, x2, y2, z, w, h, t + 16 * uya);
    const c = t === 6 ? minora : ch;
    c[0] = Math.min(c[0], x, x2); c[1] = Math.min(c[1], y, y2); c[2] = Math.max(c[2], x, x2); c[3] = Math.max(c[3], y, y2);
  };
  while (i < s.length) {
    let j = s.indexOf('\n', i); if (j < 0) j = s.length;
    let q = s.slice(i, j); i = j + 1;
    const c = q.charCodeAt(0);
    if (c === 59) {
      if (q.startsWith(';TYPE:')) { t = turi(q.slice(6)); if (/custom/i.test(q)) t = -1; }
      else if (q.startsWith(';LAYER_CHANGE')) { boshlandi = true; qatlam.push(seg.n / 8); }
      else if (q.startsWith(';Z:')) z_.push(+q.slice(3));
      else if (q.startsWith(';HEIGHT:')) h = +q.slice(8);
      else if (q.startsWith(';WIDTH:')) w = +q.slice(7);
      else if (q.startsWith(';flush_length_')) chiqindi += +q.slice(q.indexOf('=') + 1);
      else if (q.startsWith('; ')) { const e = q.indexOf(' = '); if (e > 0) cfg[q.slice(2, e)] = q.slice(e + 3); }
      continue;
    }
    const k = q.indexOf(';'); if (k >= 0) q = q.slice(0, k);
    if (c === 71) { // G
      const bosh = q.slice(0, 3);
      if (bosh === 'G1 ' || bosh === 'G0 ' || bosh === 'G2 ' || bosh === 'G3 ') {
        const X = son(q, 'X'), Y = son(q, 'Y'), Z = son(q, 'Z'), E = son(q, 'E');
        const nx = Number.isNaN(X) ? x : nisbiy ? x + X : X, ny = Number.isNaN(Y) ? y : nisbiy ? y + Y : Y;
        if (!Number.isNaN(Z)) z = nisbiy ? z + Z : Z;
        if (E > 0 && boshlandi && t >= 0 && (nx !== x || ny !== y)) {
          if (bosh[1] === '2' || bosh[1] === '3') { // yoy: mayda kesmalarga bo'linadi
            const cx = x + (son(q, 'I') || 0), cy = y + (son(q, 'J') || 0), r = Math.hypot(x - cx, y - cy);
            const a0 = Math.atan2(y - cy, x - cx); let da = Math.atan2(ny - cy, nx - cx) - a0;
            if (bosh[1] === '2' && da >= 0) da -= 2 * Math.PI;
            if (bosh[1] === '3' && da <= 0) da += 2 * Math.PI;
            const n = Math.max(2, Math.ceil(Math.abs(da) * r / 0.8));
            for (let m = 1; m <= n; m++) { const px = cx + r * Math.cos(a0 + da * m / n), py = cy + r * Math.sin(a0 + da * m / n); chiz(px, py); x = px; y = py; }
          } else chiz(nx, ny);
        }
        x = nx; y = ny;
      } else if (q.startsWith('G90')) nisbiy = false;
      else if (q.startsWith('G91')) nisbiy = true;
    } else if (q.startsWith('START_PRINT')) buyruq.start = q;
    else if (/^T\d+\s*$/.test(q)) { uya = +q.slice(1); buyruq.uyalar.push(uya); }
    else if (/^M1[49]0 S/.test(q)) buyruq.stol.push(+q.slice(6));
    else if (/^M10[49] S/.test(q)) buyruq.soplo.push(+q.slice(6));
  }
  return { seg: seg.ol(), qatlam, z: z_, cfg, chegara: ch, minora, turlar, chiqindi, buyruq };
}
