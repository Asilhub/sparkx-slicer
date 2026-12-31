// Ko'p rangli modelni dvigatel tushunadigan 3MF faylga yozadi.
// Har qism alohida hajm bo'lib o'z CFS uyasidan chop etiladi, bo'yalgan yuzalar uchburchakma-uchburchak yoziladi.

const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(fayllar) { // siqmasdan
  const T = new TextEncoder(), bol = [], mar = []; let joy = 0;
  for (const [nom, matn] of fayllar) {
    const n = T.encode(nom), d = T.encode(matn), k = crc(d);
    const bosh = (sig, u) => { const v = new DataView(new ArrayBuffer(u)); v.setUint32(0, sig, true); return v; };
    const l = bosh(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(12, 0x21, true); l.setUint32(14, k, true); l.setUint32(18, d.length, true); l.setUint32(22, d.length, true); l.setUint16(26, n.length, true);
    const c = bosh(0x02014b50, 46); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true); c.setUint32(16, k, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, joy, true);
    bol.push(l.buffer, n, d); mar.push(c.buffer, n); joy += 30 + n.length + d.length;
  }
  const mu = mar.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, fayllar.length, true); e.setUint16(10, fayllar.length, true); e.setUint32(12, mu, true); e.setUint32(16, joy, true);
  return new Blob([...bol, ...mar, e.buffer]);
}

// OrcaSlicer 3MF'ni 200 mm stol uchun deb o'qib, 260 mm stol markaziga 30 mm suradi. Shuncha oldindan ayiramiz (natija app.js da tekshiriladi).
export const SURILISH = 30;
const BOYOQ = ['4', '8', '0C', '1C']; // butun uchburchak 1-4 uyaga bo'yalgan

// p: hamma uchburchaklar, qismlar: [{bosh, oxir (uchburchak raqami), uya}], boyoq: Uint8Array (0: bo'yalmagan, 1-4: uya)
// balandlik: [[z, uya], ...] shu balandlikdan yuqorisi boshqa uyadan chiqadi
// xomBoyoq: 3MF fayldan kelgan mayda bo'yoq kodlari (uchburchak raqami -> kod)
export function uchmfYoz(p, qismlar, boyoq, balandlik = [], qatlam = 0.2, xomBoyoq = new Map()) {
  let obj = '', komp = '', sozlama = '';
  qismlar.forEach((q, n) => {
    const v = [], t = [], ix = new Map();
    for (let i = q.bosh; i < q.oxir; i++) {
      const u = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const a = i * 9 + k * 3, s = `x="${(p[a] - SURILISH).toFixed(4)}" y="${(p[a + 1] - SURILISH).toFixed(4)}" z="${p[a + 2].toFixed(4)}"`;
        let j = ix.get(s); if (j === undefined) { j = v.length; ix.set(s, j); v.push(`<vertex ${s}/>`); }
        u[k] = j;
      }
      if (u[0] === u[1] || u[1] === u[2] || u[0] === u[2]) continue;
      const kod = xomBoyoq.get(i) ?? (boyoq[i] && boyoq[i] !== q.uya + 1 ? BOYOQ[boyoq[i] - 1] : ''), b = kod ? ` paint_color="${kod}"` : '';
      t.push(`<triangle v1="${u[0]}" v2="${u[1]}" v3="${u[2]}"${b}/>`);
    }
    const id = n + 1;
    obj += `<object id="${id}" type="model"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>\n`;
    komp += `<component objectid="${id}"/>`;
    sozlama += `<part id="${id}" subtype="normal_part"><metadata key="name" value="q${id}"/><metadata key="extruder" value="${q.uya + 1}"/></part>`;
  });
  const bosh = qismlar.length + 1, X = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const f = [
    ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`],
    ['3D/3dmodel.model', `${X}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-2.5.5</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><resources>\n${obj}<object id="${bosh}" type="model"><components>${komp}</components></object>\n</resources><build><item objectid="${bosh}" printable="1"/></build></model>`],
    ['Metadata/model_settings.config', `${X}<config><object id="${bosh}"><metadata key="name" value="detal"/><metadata key="extruder" value="${qismlar[0].uya + 1}"/>${sozlama}</object><plate><metadata key="plater_id" value="1"/><model_instance><metadata key="object_id" value="${bosh}"/><metadata key="instance_id" value="0"/></model_instance></plate></config>`],
  ];
  if (balandlik.length) {
    const b = balandlik.map(([z, u], i) => `<range min_z="${z}" max_z="${balandlik[i + 1]?.[0] ?? 1000}"><option opt_key="layer_height">${qatlam}</option><option opt_key="extruder">${u + 1}</option></range>`).join('');
    f.push(['Metadata/layer_config_ranges.xml', `${X}<objects><object id="1">${b}</object></objects>`]);
  }
  return zip(f);
}

// ---------- 3MF o'qish: qismlar, ranglar va bo'yoq saqlanadi ----------
async function ochZip(buf) {
  const v = new DataView(buf), T = new TextDecoder(); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('3MF fayl buzuq');
  const f = new Map(); let o = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0; n--) {
    const usul = v.getUint16(o + 10, true), siq = v.getUint32(o + 20, true), nu = v.getUint16(o + 28, true), xu = v.getUint16(o + 30, true), iu = v.getUint16(o + 32, true), j = v.getUint32(o + 42, true);
    const nom = T.decode(new Uint8Array(buf, o + 46, nu)); o += 46 + nu + xu + iu;
    const d = j + 30 + v.getUint16(j + 26, true) + v.getUint16(j + 28, true);
    f.set(nom.replace(/^\//, '').toLowerCase(), async () => {
      const x = new Blob([new Uint8Array(buf, d, siq)]);
      return usul === 8 ? new Response(x.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : x.text();
    });
  }
  return f;
}
const at = (s, n) => { const m = new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(s); return m ? m[1] : null; };
const BIR = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const mat = (s) => { const m = (s || '').trim().split(/\s+/).map(Number); return m.length === 12 && m.every(Number.isFinite) ? m : BIR; };
const kop = (a, b) => { // avval a, keyin b (3MF qator-vektor tartibi)
  const r = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j] + (i === 3 ? b[9 + j] : 0));
  return r;
};

// Bo'yoq kodidagi har bir rang raqamini almashtiradi. Kod oxiridan o'qiladi. Eng katta bo'lakning rangini ham qaytaradi.
export function boyoqKod(kod, almash) {
  const c = [...kod].reverse().map((x) => parseInt(x, 16)), chiq = [], ulush = {}; let i = 0;
  (function oqi(kat) {
    const x = c[i++]; if (x === undefined) throw new Error('kod');
    if (x & 3) { chiq.push(x); for (let k = 0; k <= (x & 3); k++) oqi(kat / ((x & 3) + 1)); return; }
    let h = x >> 2; if (h === 3) { let y; do { y = c[i++]; h += y; } while (y === 15); }
    const y = h ? almash(h) : 0; ulush[y] = (ulush[y] || 0) + kat;
    if (y < 3) chiq.push(y << 2); else { chiq.push(12); chiq.push(y - 3); }
  })(1);
  const eng = +Object.entries(ulush).sort((a, b) => b[1] - a[1])[0][0];
  return { kod: chiq.reverse().map((x) => x.toString(16).toUpperCase()).join(''), eng, bir: Object.keys(ulush).length === 1 };
}

// Natija: {p, qismlar: [{nom, bosh, oxir, rang}], boyoq: Map(uchburchak -> kod), ranglar: ['#rrggbb', ...]}; rang 1 dan boshlanadi
export async function uchmfOqi(buf) {
  const f = await ochZip(buf), obyekt = new Map(), birlik = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
  const asosiy = [...f.keys()].find((k) => k === '3d/3dmodel.model') ?? [...f.keys()].find((k) => k.endsWith('.model'));
  if (!asosiy) throw new Error('3MF ichida model yoʻq');
  const sozlama = {}; // obyekt va qism raqami -> {nom, rang, tur}
  const ms = f.get('metadata/model_settings.config');
  if (ms) for (const o of (await ms()).matchAll(/<object\s+id="(\d+)"[^>]*>([\s\S]*?)<\/object>/g)) {
    const meta = (t) => Object.fromEntries([...t.matchAll(/<metadata\s+key="(name|extruder)"\s+value="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const bolim = o[2].indexOf('<part'), b = meta(bolim < 0 ? o[2] : o[2].slice(0, bolim)); sozlama[o[1]] = { ...b };
    [...o[2].matchAll(/<part\s+id="(\d+)"[^>]*?(?:subtype="([^"]*)")?[^>]*>([\s\S]*?)<\/part>/g)].forEach((q) => { sozlama[`${o[1]}/${q[1]}`] = { ...b, ...meta(q[3]), tur: q[2] }; });
  }
  let ranglar = []; const ps = f.get('metadata/project_settings.config');
  if (ps) try { ranglar = (JSON.parse(await ps()).filament_colour || []).map((x) => x.slice(0, 7)); } catch { /* ranglar shart emas */ }
  let olchov = 1, qur = '';
  async function yukla(yol) {
    if (!f.has(yol)) throw new Error('3MF ichida qism yetishmaydi');
    const s = await f.get(yol)(); if (yol === asosiy) { olchov = birlik[at(/<model[^>]*>/.exec(s)?.[0] || '', 'unit') || 'millimeter'] || 1; qur = /<build[\s\S]*?<\/build>/.exec(s)?.[0] || ''; }
    const kerak = new Set();
    for (const m of s.matchAll(/<object\s([^>]*)>([\s\S]*?)<\/object>/g)) {
      const o = { tur: at(m[1], 'type'), nom: at(m[1], 'name') };
      if (m[2].includes('<mesh')) {
        o.v = []; for (const x of m[2].matchAll(/<vertex\s([^>]*)>/g)) o.v.push(+at(x[1], 'x'), +at(x[1], 'y'), +at(x[1], 'z'));
        o.t = []; o.b = []; for (const x of m[2].matchAll(/<triangle\s([^>]*)>/g)) { o.t.push(+at(x[1], 'v1'), +at(x[1], 'v2'), +at(x[1], 'v3')); o.b.push(at(x[1], 'paint_color') || at(x[1], 'slic3rpe:mmu_segmentation')); }
      } else o.k = [...m[2].matchAll(/<component\s([^>]*)>/g)].map((x) => { const y = (at(x[1], 'p:path') || yol).replace(/^\//, '').toLowerCase(); if (y !== yol) kerak.add(y); return { yol: y, id: at(x[1], 'objectid'), m: mat(at(x[1], 'transform')) }; });
      obyekt.set(`${yol}#${at(m[1], 'id')}`, o);
    }
    for (const y of kerak) if (![...obyekt.keys()].some((k) => k.startsWith(`${y}#`))) await yukla(y);
  }
  await yukla(asosiy);
  const p = [], boyoq = new Map(), qismlar = [];
  function qosh(kalit, M, ildiz) {
    const o = obyekt.get(kalit); if (!o) throw new Error('3MF ichida qism yetishmaydi');
    if (o.k) { for (const c of o.k) qosh(`${c.yol}#${c.id}`, kop(c.m, M), ildiz); return; }
    const id = kalit.split('#')[1], z = sozlama[`${ildiz}/${id}`] || sozlama[ildiz] || {};
    if (!o.v?.length || (z.tur && z.tur !== 'normal_part') || (o.tur && o.tur !== 'model')) return;
    const bosh = p.length / 9, teskari = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]) < 0;
    for (let i = 0; i < o.t.length; i += 3) {
      if (o.b[i / 3]) boyoq.set(p.length / 9, o.b[i / 3]);
      for (const j of teskari ? [i, i + 2, i + 1] : [i, i + 1, i + 2]) {
        const a = o.t[j] * 3, x = o.v[a], y = o.v[a + 1], q = o.v[a + 2];
        for (let k = 0; k < 3; k++) p.push((x * M[k] + y * M[3 + k] + q * M[6 + k] + M[9 + k]) * olchov);
      }
    }
    qismlar.push({ nom: (z.name || o.nom || `Qism ${qismlar.length + 1}`).replace(/\.(stl|step|stp|obj)$/i, ''), bosh, oxir: p.length / 9, rang: +z.extruder || 1 });
  }
  for (const m of qur.matchAll(/<item\s([^>]*)>/g)) if (at(m[1], 'printable') !== '0') {
    const id = at(m[1], 'objectid'); qosh(`${asosiy}#${id}`, mat(at(m[1], 'transform')), id);
  }
  if (!p.length) throw new Error('3MF ichida chop etiladigan detal yoʻq');
  return { p: new Float32Array(p), qismlar, boyoq, ranglar };
}
