// Ilova mantig'i: model, ranglar, sozlama va kesish. Bu sahifada faqat 3D ko'rinish bor.
// Tugma va panellar Mac'ning o'ziniki (Sources/oyna.swift): holat ularga kor() bilan boradi, buyruqlar buyruq() orqali keladi.
import * as THREE from 'three';
import { sahnaYasa } from '/web/sahna.js';
import { stlOqi, chegara, joyla, normal, tahlil, tekisTomon, stlYoz, qoshnilar, tarqat } from '/web/geom.js';
import { gcodeOqi, TURLAR } from '/web/gcode.js';
import { uchmfYoz, uchmfOqi, boyoqKod, SURILISH } from '/web/uchmf.js';
import { PLASTIK, SIFAT, INFILL, SOPLO, STOL, GURUH, BOSHLANGICH, BOLIM, YASHIRIN, bir, yig, tozalashHajmi } from '/web/sozlama.js';

const STOL_MM = 260, BALAND = 255;
const canvas = document.getElementById('c');

async function api(yol, tana, tur = 'json') {
  const r = await fetch(yol, tana === undefined ? {} : { method: 'POST', body: tana });
  if (!r.ok) { let x; try { x = (await r.json()).xato; } catch { /* json emas */ } throw new Error(x || `Xatolik ${r.status}`); }
  return r[tur]();
}
const q = (o) => new URLSearchParams(o).toString().replace(/\+/g, '%20');
const oynaga = (m) => window.webkit?.messageHandlers.oyna.postMessage(m);
const sora = (sarlavha, matn, tugmalar) => window.webkit.messageHandlers.sora.postMessage({ sarlavha, matn, tugmalar }); // tanlangan tugma raqami

// ---------- Holat ----------
let prof, s = structuredClone(BOSHLANGICH);
let xom = null, nom = '', q0 = new THREE.Quaternion(), olchov = [1, 1, 1], tarix = [];
let nuqta = null, tah = null, ch = null, konfig = null;
let natija = null, korinish = 'model', uya = 0, uyaQolda = false, uyalar = null, ish = 0;
let eskiYol = false, avtoT = 0, kesilyapti = null;   // eskiYol: ekranda oldingi kesish turibdi, yangisi tayyorlanmoqda
let bandlik = null, qs = 1, qsMax = 1, kesim = 0, yoqilgan = TURLAR.map(() => true), xatolar = [];
// Ranglar. uya raqami 0-3; qism.uya null bo'lsa asosiy uya; boyoq: 0 yoki uya + 1
let qismlar = [], boyoq = new Uint8Array(0), xomBoyoq = new Map(), balandlik = [], qoshni = null;
let rejim = null, qalam = { uya: 1, usul: 'yuza' };  // rejim: null | 'yotqiz' | 'boya'

const ODDIY_RANG = ['#cfd2d6', '#c8553d', '#3f7fbf', '#e0b040'];
const uyaRangi = (i) => (uyalar ? (uyalar[i].tur ? uyalar[i].rang : '#8a8d91') : ODDIY_RANG[i]);
const qismUya = (x) => x.uya ?? uya;
function ishlatilgan() {
  const u = new Set();
  if (!xom) return u.add(uya);
  for (const x of qismlar) { u.add(qismUya(x)); for (let i = x.bosh; i < x.oxir; i++) if (boyoq[i]) u.add(boyoq[i] - 1); }
  for (const b of balandlik) if (b.z > 0 && b.z < ch.olcham[2]) u.add(b.uya);
  for (const k of xomBoyoq.values()) boyoqKod(k, (r) => { u.add(r - 1); return r; });
  return u;
}

// ---------- Mac oynasiga holat ----------
let korT = 0;
function kor() { if (!korT) korT = setTimeout(() => { korT = 0; oynaga({ holat: holat() }); }, 0); }
function holat() {
  const k = konfig, kop = [...ishlatilgan()].sort(), g = natija?.g;
  const qolda = {}; for (const x in GURUH) { const l = GURUH[x].filter((y) => y in s.qolda.process); if (l.length) qolda[x] = 'Qoʻlda: ' + l.map((y) => `${y} = ${s.qolda.process[y]}`).join(', '); }
  return {
    bor: !!xom, nom, olcham: ch?.olcham ?? [0, 0, 0], foizOlcham: olchov.every((o) => Math.abs(o - olchov[0]) < 1e-9) ? olchov[0] * 100 : 0,
    mutanosib, orqaga: tarix.length > 0, korinish, rejim: rejim ?? '', band: bandlik?.matn ?? '', toxtaydi: !!bandlik?.toxtaydi, yangilanmoqda: eskiYol,
    plastik: s.plastik, sifat: s.sifat, tayanch: s.tayanch, hoshiya: s.hoshiya, tezlik: s.tezlik,
    naqsh: k.process.sparse_infill_pattern, foiz: parseInt(k.process.sparse_infill_density, 10),
    soplo: parseInt(bir(k.filament.nozzle_temperature), 10), stol: parseInt(bir(k.filament.textured_plate_temp), 10),
    soploOz: SOPLO[0] in s.qolda.filament[s.plastik], stolOz: STOL[0] in s.qolda.filament[s.plastik],
    tayanchIzoh: xom ? k.izoh.tayanch : '', hoshiyaIzoh: xom ? k.izoh.hoshiya : '', ichiIzoh: natija?.ichiIzoh ?? '', plastikOgoh: k.ogoh, qolda,
    ozgargan: Object.keys(qoldaRoyxat()).length, ogohlar: ogohlar().map(([matn, xato]) => ({ matn, xato: !!xato })), kesaOladi: !!xom && !ogohlar().some((x) => x[1]),
    uya, ranglar: [0, 1, 2, 3].map(uyaRangi), kop,
    qismlar: qismlar.map((x) => ({ nom: x.nom, uya: x.uya ?? -1 })), balandlik: balandlik.map((b) => ({ z: b.z, uya: b.uya })), boyalgan: boyoq.some((x) => x) || xomBoyoq.size > 0,
    qalamUya: qalam.uya, qalamUsul: qalam.usul,
    qs, qsMax, qz: g ? g.z[qs - 1] ?? 0 : 0, kesim, turlar: TURLAR.map((t, i) => ({ nom: t[0], rang: t[1], yoq: yoqilgan[i] })),
    natija: natija && { vaqt: natija.vaqtUz, gramm: natija.gramm, izoh: natija.izoh, fayl: natija.fayl, yaroqli: natija.yaroqli, plastik: natija.plastik, uyalar: natija.uyalar, almashish: natija.almashish, chiqindi: natija.chiqindi },
  };
}
const xabar = (matn, xato = false) => oynaga({ xabar: matn, xato });
async function band(matn, f, toxtaydi = false) {
  bandlik = { matn, toxtaydi }; kor();
  const t0 = Date.now(), soat = setInterval(() => { const n = Math.round((Date.now() - t0) / 1000); if (n >= 5) { bandlik.matn = `${matn} ${n} s${toxtaydi && n >= 15 ? ', murakkab detal, biroz kuting' : ''}`; kor(); } }, 1000);
  try { return await f(); } catch (e) { xabar(e.message, true); } finally { clearInterval(soat); bandlik = null; kor(); }
}

// ---------- 3D sahna ----------
const S = sahnaYasa(canvas), { kam, modelM } = S;
const qorongi = matchMedia('(prefers-color-scheme: dark)');
qorongi.addEventListener('change', () => S.fon(qorongi.matches));
const hajm = () => S.hajm(innerWidth, innerHeight);
addEventListener('resize', () => { hajm(); if (!xom) qara(); });
function qara() {
  const o = ch ? ch.olcham : [STOL_MM, STOL_MM, 0];
  const r = Math.max(45, Math.hypot(...o) / 2) / Math.sin(15 * Math.PI / 180) * (kam.aspect < 1 ? 1 / kam.aspect : 1);
  S.boshqar.target.set(ch ? (ch.min[0] + ch.max[0]) / 2 : 130, ch ? (ch.min[1] + ch.max[1]) / 2 : 130, ch ? o[2] / 2 : 0);
  kam.position.copy(S.boshqar.target).add(new THREE.Vector3(-0.5, -0.95, 0.72).normalize().multiplyScalar(r * (ch ? 1.12 : 0.86)));
  S.boshqar.update(); S.chiz();
}
function tomondan(x, y, z) {
  const d = kam.position.distanceTo(S.boshqar.target);
  kam.position.copy(S.boshqar.target).add(new THREE.Vector3(x, y, z).normalize().multiplyScalar(d)); S.boshqar.update(); S.chiz();
}
function rangKor() {
  S.ranglar([0, 1, 2, 3].map(uyaRangi));
  if (!xom) return;
  const tri = new Uint8Array(xom.length / 9);
  for (const x of qismlar) tri.fill(qismUya(x), x.bosh, x.oxir);
  for (let i = 0; i < tri.length; i++) if (boyoq[i]) tri[i] = boyoq[i] - 1;
  S.triRang((i) => tri[i]); S.balandRang(balandlik.map((b) => ({ z: b.z + 0.01, uya: b.uya })));
}
function qatlamKor() {
  const g = natija.g, z = g.z[qs - 1] ?? 0, oxir = qs >= g.qatlam.length;
  S.yolSon(oxir ? g.seg.length / 8 : g.qatlam[qs], z, korinish === 'ichi' && kesim ? ch.min[1] + ch.olcham[1] * kesim / 100 : 0);
  S.arvoh.visible = korinish === 'ichi' && !oxir && !kesim;
}
// Infill eng yaxshi ko'rinadigan qatlam: o'rtaga yaqin va infilli ko'p
function infillQatlami(g) {
  const uz = new Float64Array(g.qatlam.length);
  for (let n = 0; n < uz.length; n++) for (let i = g.qatlam[n] * 8, e = (g.qatlam[n + 1] ?? g.seg.length / 8) * 8; i < e; i += 8)
    if (g.seg[i + 7] % 16 === 3) uz[n] += Math.hypot(g.seg[i + 2] - g.seg[i], g.seg[i + 3] - g.seg[i + 1]);
  const max = Math.max(...uz); if (max < 5) return 0;
  let eng = 0;
  uz.forEach((v, n) => { if (v > max * 0.6 && (!eng || Math.abs(n - uz.length / 2) < Math.abs(eng - 1 - uz.length / 2))) eng = n + 1; });
  return eng;
}
function korinishQoy(v) {
  const eski = korinish;
  korinish = natija || eskiYol ? v : 'model';
  const m = korinish === 'model';
  modelM.visible = !!xom && m; S.yolKor(!m); S.arvoh.visible = false;
  if (!m) rejimQoy(null);
  if (!m && natija) {
    S.ipRang(korinish === 'ichi');
    if (eski !== korinish) { kesim = 0; qs = (korinish === 'ichi' && infillQatlami(natija.g)) || natija.g.qatlam.length; }
    qatlamKor();
  } else S.soya();
  kor();
}

// ---------- Model ----------
async function modellarni(f) {
  const r = await band('Model oʻqilmoqda…', f);
  if (!r?.modellar.length) return;
  await band('Model oʻqilmoqda…', async () => {
    let l = r.modellar;
    if (l[0].uchmf) { // avval o'zimiz o'qiymiz: qism va ranglar saqlanadi. Bo'lmasa dvigatel STL'ga aylantirib beradi.
      let m = null; try { m = await uchmfOqi(await api(`/api/stl?${q({ id: l[0].id })}`, undefined, 'arrayBuffer')); } catch (e) { console.warn(e); }
      if (m) return uchmfQoy(m, l[0].nom);
      l = (await api(`/api/aylantir?${q({ id: l[0].id })}`, '')).modellar;
    }
    let tanlangan = l;
    if (l.length > 1) {
      const n = await sora('Bu faylda bir nechta detal bor', 'Birga ochsangiz, har biriga alohida rang berish mumkin.', ['Hammasi birga', ...l.map((x) => x.nom)]);
      if (n > 0) tanlangan = [l[n - 1]];
    }
    const bol = []; for (const x of tanlangan) bol.push([x.nom, stlOqi(await api(`/api/stl?${q({ id: x.id })}`, undefined, 'arrayBuffer'))]);
    const p = new Float32Array(bol.reduce((a, b) => a + b[1].length, 0)), qis = []; let j = 0;
    for (const [n, x] of bol) { p.set(x, j); qis.push({ nom: n, bosh: j / 9, oxir: (j + x.length) / 9, uya: null }); j += x.length; }
    modelQoy(p, tanlangan.length === 1 ? tanlangan[0].nom : l[0].nom, qis);
  });
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
function uchmfQoy(m, n) {
  const soni = new Set(m.qismlar.map((x) => x.rang)); for (const k of m.boyoq.values()) boyoqKod(k, (r) => { soni.add(r); return r; });
  const rang = [...soni].sort((a, b) => a - b);
  if (rang.length === 1) return modelQoy(m.p, n, m.qismlar.map((x) => ({ nom: x.nom, bosh: x.bosh, oxir: x.oxir, uya: null })));
  // Fayldagi har rangga CFS'dagi eng yaqin rangli, plastigi mos uya. Uyalar yetmasa oxirgilari takrorlanadi.
  const bor = [0, 1, 2, 3].filter((i) => !uyalar || mos(uyalar[i].tur)), band_ = new Set(), xarita = {};
  for (const r of rang) {
    const c = rgb(m.ranglar[r - 1] || ODDIY_RANG[(r - 1) % 4]), d = (i) => { const e = rgb(uyaRangi(i)); return Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) + (band_.has(i) ? 1000 : 0); };
    const u = (bor.length ? bor : [0, 1, 2, 3]).reduce((a, b) => (d(b) < d(a) ? b : a)); band_.add(u); xarita[r] = u;
  }
  if (bor.length < rang.length && uyalar) xabar(`Faylda ${rang.length} ta rang bor, CFS'da mos plastik ${bor.length} ta. Ranglarni oʻzingiz tanlang.`, true);
  const by = new Uint8Array(m.p.length / 9), xb = new Map();
  for (const [i, k] of m.boyoq) { const y = boyoqKod(k, (r) => xarita[r] + 1); by[i] = y.eng; if (!y.bir) xb.set(i, y.kod); }
  modelQoy(m.p, n, m.qismlar.map((x) => ({ nom: x.nom, bosh: x.bosh, oxir: x.oxir, uya: xarita[x.rang] })), by, xb);
}
function modelQoy(p, n, qis, by = new Uint8Array(p.length / 9), xb = new Map()) {
  xom = p; nom = n; q0 = new THREE.Quaternion(); olchov = [1, 1, 1]; tarix = []; qismlar = qis; boyoq = by; xomBoyoq = xb; balandlik = []; qoshni = null; rejim = null;
  yangila();
  const t = tekisTomon(nuqta);
  if (t.kerak) { pastga(t.eng.d); xabar('Detalni eng yaxshi yotadigan tomoniga burdim. Asliga qaytarish: ⌘Z'); }
  qara();
}
const matritsa = () => { // avval o'lcham (model o'qlarida), keyin burish
  const e = new THREE.Matrix4().makeRotationFromQuaternion(q0).multiply(new THREE.Matrix4().makeScale(...olchov)).elements;
  return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
};
function yangila() { // model yoki sozlama o'zgardi: eski kesish endi yaroqsiz
  if (xom) {
    nuqta = joyla(xom, matritsa()); ch = chegara(nuqta); tah = tahlil(nuqta);
    S.model(nuqta); rangKor(); eskiYol = false; korinish = 'model';
  }
  sozlamaKor();
}
function eslab() { tarix.push({ q0: q0.clone(), olchov: [...olchov], qismlar: qismlar.map((x) => ({ ...x })), boyoq: boyoq.slice(), xomBoyoq: new Map(xomBoyoq), balandlik: balandlik.map((b) => ({ ...b })) }); if (tarix.length > 40) tarix.shift(); }
function orqaga() { const t = tarix.pop(); if (t) { ({ q0, olchov, qismlar, boyoq, xomBoyoq, balandlik } = t); yangila(); } }
function bur(o, daraja) { eslab(); q0.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...o), daraja * Math.PI / 180)).normalize(); yangila(); }
function pastga(d) { eslab(); q0.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...d).normalize(), new THREE.Vector3(0, 0, -1))).normalize(); yangila(); }
function yotqiz() { const t = tekisTomon(nuqta); if (t.eng && t.eng.d[2] > -0.9999) pastga(t.eng.d); else xabar(t.eng ? 'Detal allaqachon yaxshi yotibdi' : 'Tekis tomoni topilmadi, yuzani oʻzingiz tanlang'); }

function rejimQoy(r) { rejim = r; canvas.classList.toggle('tanlash', !!r); S.boshqar.enabled = true; kor(); }
let bosildi = null;
canvas.addEventListener('pointerdown', (e) => { bosildi = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!rejim || !bosildi || Math.hypot(e.clientX - bosildi[0], e.clientY - bosildi[1]) > 4) return;
  const nur = new THREE.Raycaster();
  nur.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), kam);
  const u = nur.intersectObject(modelM)[0];
  if (!u) return;
  if (rejim === 'yotqiz') { rejimQoy(null); pastga(normal(nuqta, u.faceIndex * 9).slice(0, 3)); } else boya(u.faceIndex);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') rejimQoy(null); });

let mutanosib = true;
function olchamQoy(k, v) { // k: 0-2 o'q (mm), 3 foiz
  if (!xom || !(v > 0)) return kor();
  eslab();
  if (k === 3) olchov = [v / 100, v / 100, v / 100];
  else {
    const n = v / ch.olcham[k];
    if (mutanosib) olchov = olchov.map((o) => o * n);
    else { // stol o'qi model o'qlaridan qaysi biriga to'g'ri kelsa, o'shani cho'zamiz
      const m = matritsa().slice(k * 3, k * 3 + 3).map(Math.abs), j = m.indexOf(Math.max(...m));
      if (m.some((x, i) => i !== j && x > 1e-3 * m[j])) { tarix.pop(); kor(); return xabar('Qiya turgan detalning bitta tomonini choʻzib boʻlmaydi. Avval toʻgʻri buring.', true); }
      olchov = olchov.map((o, i) => (i === j ? o * n : o));
    }
  }
  yangila();
}

// ---------- Ranglar ----------
function rangOzgar(f) { eslab(); f(); rangKor(); sozlamaKor(); }
function boya(tri) {
  qoshni ??= qoshnilar(xom);
  const x = qismlar.find((k) => tri >= k.bosh && tri < k.oxir), l = tarqat(nuqta, qoshni, tri, qalam.usul === 'yuza' ? 12 : undefined).filter((i) => i >= x.bosh && i < x.oxir);
  const v = qismUya(x) === qalam.uya ? 0 : qalam.uya + 1;
  rangOzgar(() => { for (const i of l) { boyoq[i] = v; xomBoyoq.delete(i); } });
}
// Butunlay bir rangga bo'yalgan alohida bo'lak dvigatelga alohida hajm bo'lib boradi: ichi ham o'sha rangda chiqadi
function hajmlar() {
  if (!boyoq.some((x) => x) || xomBoyoq.size) return { p: nuqta, l: qismlar.map((x) => ({ bosh: x.bosh, oxir: x.oxir, uya: qismUya(x) })), b: boyoq, x: xomBoyoq };
  qoshni ??= qoshnilar(xom);
  const kordi = new Uint8Array(boyoq.length), tartib = [], l = [];
  for (const x of qismlar) {
    const asosiy = [], alohida = [];
    for (let i = x.bosh; i < x.oxir; i++) if (!kordi[i]) {
      const t = tarqat(nuqta, qoshni, i).filter((j) => j >= x.bosh && j < x.oxir); t.forEach((j) => { kordi[j] = 1; });
      const c = boyoq[i]; if (c && t.length < x.oxir - x.bosh && t.every((j) => boyoq[j] === c)) alohida.push([c - 1, t]); else asosiy.push(...t);
    }
    if (asosiy.length) l.push({ bosh: tartib.length, oxir: tartib.length + asosiy.length, uya: qismUya(x) }); for (const j of asosiy) tartib.push(j);
    for (const [u, t] of alohida) { l.push({ bosh: tartib.length, oxir: tartib.length + t.length, uya: u }); for (const j of t) tartib.push(j); }
  }
  const p = new Float32Array(nuqta.length), b = new Uint8Array(boyoq.length);
  tartib.forEach((j, i) => { p.set(nuqta.subarray(j * 9, j * 9 + 9), i * 9); b[i] = boyoq[j]; });
  return { p, l, b, x: new Map() };
}
// Rang almashganda soplo tozalanadigan minora uchun detal yonidan bo'sh joy. Yo'q bo'lsa null.
function minoraJoyi(rangSoni) {
  const h = konfig.process.brim_type === 'no_brim' ? 0 : +konfig.process.brim_width || 0, en = 36, uz = rangSoni > 2 ? 60 : 38, o = h + 4 + (konfig.process.enable_support === '1' ? 6 : 0);
  const [a, b] = [ch.min, ch.max], ich = (v, e) => Math.min(STOL_MM - e - 6, Math.max(8, v));
  const mx = ich((a[0] + b[0]) / 2 - en / 2, en), my = ich((a[1] + b[1]) / 2 - uz / 2, uz);
  return [[mx, b[1] + o], [b[0] + o, my], [a[0] - o - en, my], [mx, a[1] - o - uz]].find(([x, y]) => x >= 4 && y >= 4 && x + en <= STOL_MM - 4 && y + uz <= STOL_MM - 4)?.map((v) => v + 4) ?? null;
}

// ---------- Sozlamalar ----------
let saqlaT = 0;
function saqlaSozlama() { clearTimeout(saqlaT); saqlaT = setTimeout(() => api('/api/sozlama', JSON.stringify(s)).catch((e) => xabar('Sozlama saqlanmadi: ' + e.message, true)), 250); }
const JOY = { tegish: 1e4, osilma: 0, balandlik: 1 };
function qoldaRoyxat() { const f = s.qolda.filament[s.plastik]; return { ...s.qolda.process, ...s.qolda.printer, ...f }; }
const mos = (tur) => tur.toUpperCase().startsWith(PLASTIK[s.plastik].nom);

function sozlamaKor() {
  konfig = yig(prof, s, tah || JOY, ch?.olcham || [50, 50, 20]);
  natijaTozala(); uyaTanla(); kor();
}
function sigmaydi() {
  if (!ch) return false;
  const h = konfig.process.brim_type === 'no_brim' ? 0 : +konfig.process.brim_width || 0;
  return ch.olcham[0] + 2 * h > STOL_MM || ch.olcham[1] + 2 * h > STOL_MM || ch.olcham[2] > BALAND;
}
function ogohlar() {
  const l = xatolar.map((x) => [x, 1]);
  if (!xom) return l;
  if (sigmaydi()) l.push([`Stolga sigʻmaydi. Eng koʻpi ${STOL_MM} × ${STOL_MM} × ${BALAND} mm, hoshiya bilan birga.`, 1]);
  if (Math.max(...ch.olcham) < 3) l.push(['Detal juda kichik. Oʻlchami dyuym yoki metrda boʻlishi mumkin, tekshiring.', 0]);
  if (tah.tegish < 5) l.push(['Detal stolga deyarli tegmaydi. Yaxshi tomoniga yotqizing.', 0]);
  const u = [...ishlatilgan()].sort(), yot = uyalar ? u.filter((i) => !mos(uyalar[i].tur)) : [];
  if (u.length > 1) {
    if (yot.length) l.push([`${yot.map((i) => 'ABCD'[i]).join(', ')} uyasida ${PLASTIK[s.plastik].nom} yoʻq. Koʻp rangda hamma uyadagi plastik bir turda boʻlishi kerak.`, 1]);
    if (!sigmaydi() && !minoraJoyi(u.length)) l.push(['Koʻp rang uchun detal yonida soplo tozalash minorasiga joy qolmadi. Detalni kichraytiring yoki buring.', 1]);
    if (s.plastik === 'tpu') l.push(['TPU yumshoq, CFS rang almashtirganda tiqilib qolishi mumkin.', 0]);
  } else if (yot.length) l.push([`CFS'ning ${'ABCD'[yot[0]]} uyasida ${PLASTIK[s.plastik].nom} yoʻq, uyani tekshiring.`, 0]);
  return l;
}
function ozgart(f) { f(); saqlaSozlama(); sozlamaKor(); }
const tozala = (g) => GURUH[g].forEach((k) => delete s.qolda.process[k]);
function gradus(kalit, a, b, v) { // v null bo'lsa profil qiymatiga qaytadi
  const f = s.qolda.filament[s.plastik];
  ozgart(() => {
    kalit.forEach((k) => delete f[k]);
    if (v === null) return;
    const x = Math.min(b, Math.max(a, Math.round(v))), asl = yig(prof, s, tah || JOY, [50, 50, 20]).asl.filament;
    if (kalit.some((k) => +bir(asl[k]) !== x)) kalit.forEach((k) => { f[k] = `${x}`; });
  });
}
function uyaTanla() {
  const eski = uya;
  if (!uyaQolda) uya = Math.max(0, uyalar ? uyalar.findIndex((x) => mos(x.tur)) : 0);
  if (uya !== eski && natija) natijaTozala();
  rangKor();
}

// "Hamma sozlamalar" ro'yxati
const matnga = (v) => (Array.isArray(v) ? (v.length === 1 ? String(v[0]) : JSON.stringify(v)) : String(v ?? ''));
const matndan = (m, asl) => { if (!Array.isArray(asl)) return m; if (asl.length === 1) return [m]; const v = JSON.parse(m); if (!Array.isArray(v)) throw new Error(); return v; };
const qoldaJoy = (tur) => (tur === 'filament' ? s.qolda.filament[s.plastik] : s.qolda[tur]);
function royxat() {
  const bor = new Set(), bolimlar = BOLIM.map(([n, t, k]) => [n, t, Object.entries(k)]);
  for (const [, t, k] of bolimlar) k.forEach(([x]) => bor.add(t + x));
  for (const [t, n] of [['process', 'Boshqa: chop etish'], ['filament', 'Boshqa: plastik'], ['printer', 'Boshqa: printer']])
    bolimlar.push([n, t, Object.keys(konfig[t]).filter((k) => !bor.has(t + k) && !YASHIRIN.has(k)).sort().map((k) => [k, k.replaceAll('_', ' ')])]);
  return bolimlar.map(([n, tur, l]) => ({ nom: tur === 'filament' ? `${n} (${PLASTIK[s.plastik].nom})` : n, qatorlar: l.filter(([k]) => k in konfig[tur]).map(([kalit, y]) => ({ tur, kalit, nom: y, qiymat: matnga(konfig[tur][kalit]), asl: matnga(konfig.asl[tur][kalit]), oz: kalit in qoldaJoy(tur) })) }));
}
function qiymatQoy({ tur, kalit, qiymat }) { // qiymat null: asliga qaytadi
  const joy = qoldaJoy(tur), asl = konfig.asl[tur][kalit];
  if (qiymat === null) return ozgart(() => delete joy[kalit]);
  let yangi; try { yangi = matndan(qiymat, asl); } catch { return xabar('Bu qiymat roʻyxat koʻrinishida boʻlishi kerak', true); }
  ozgart(() => { if (matnga(yangi) === matnga(asl)) delete joy[kalit]; else joy[kalit] = yangi; });
}

// ---------- Kesish ----------
function natijaTozala() {
  const korib = korinish !== 'model' && (natija || eskiYol);
  ish++; natija = null; xatolar = []; clearTimeout(avtoT);
  if (korib && !ogohlar().some((x) => x[1])) { // qatlamlarga qarab turilgan bo'lsa, yangi sozlama bilan o'zi qayta kesadi
    eskiYol = true; avtoT = setTimeout(() => kes(korinish, true), 450);
  } else { eskiYol = false; korinishQoy('model'); }
}
// Gcode ichidagi haqiqiy qiymatlar so'ralgan bilan bir xilmi
function solishtir(g, k, u, chg) {
  const x = [], c = g.cfg, son = (v) => parseFloat(bir(v)), kop = u.length > 1;
  const st = /EXTRUDER_TEMP=(\d+).*BED_TEMP=(\d+)/.exec(g.buyruq.start);
  const T1 = son(k.filament.nozzle_temperature_initial_layer), B1 = son(k.filament.textured_plate_temp_initial_layer);
  const T = son(k.filament.nozzle_temperature), B = son(k.filament.textured_plate_temp), TX = kop ? son(k.filament.nozzle_temperature_range_high) : T;
  if (c.printer_model !== 'SPARKX i7') x.push(`Printer notoʻgʻri: ${c.printer_model}`);
  if (!st) x.push('Boshlangʻich buyruq topilmadi');
  else if (+st[1] !== T1 || +st[2] !== B1) x.push(`Gradus mos emas: faylda ${st[1]}°/${st[2]}°, soʻralgani ${T1}°/${B1}°`);
  if (g.buyruq.soplo.some((v) => v !== 0 && v !== T && v !== T1 && v !== TX)) x.push('Faylda kutilmagan soplo gradusi bor');
  if (g.buyruq.stol.some((v) => v !== 0 && v !== B && v !== B1)) x.push('Faylda kutilmagan stol gradusi bor');
  const fu = [...new Set(g.buyruq.uyalar)].sort();
  if (fu.join() !== u.join()) x.push(`CFS uyasi mos emas: faylda ${fu.map((i) => 'ABCD'[i]).join(', ') || 'yoʻq'}, soʻralgani ${u.map((i) => 'ABCD'[i]).join(', ')}`);
  if (!g.seg.length) x.push('Faylda chop etiladigan narsa yoʻq');
  const [a, m] = [g.chegara, g.minora];
  for (const b of [a, m]) if (b[0] !== Infinity && (b[0] < 0 || b[1] < 0 || b[2] > STOL_MM || b[3] > STOL_MM)) x.push('Yoʻl stoldan chiqib ketadi');
  if (kop) {
    if (m[0] < a[2] && m[2] > a[0] && m[1] < a[3] && m[3] > a[1]) x.push('Tozalash minorasi detalga tegib qolgan');
    // tayanch va hoshiya tashqarida bo'lishi mumkin, detalning o'zi esa ichkarida qolishi shart
    if (a[0] > chg.min[0] + 1.5 || a[1] > chg.min[1] + 1.5 || a[2] < chg.max[0] - 1.5 || a[3] < chg.max[1] - 1.5) x.push('Detal faylda boshqa joyga surilib qolgan');
  }
  for (const n of ['layer_height', 'wall_loops', 'sparse_infill_pattern', 'enable_support', 'brim_type'])
    if (parseFloat(c[n]) !== parseFloat(k.process[n]) && c[n] !== String(k.process[n])) x.push(`${n}: faylda ${c[n]}, soʻralgani ${k.process[n]}`);
  if (parseFloat(c.sparse_infill_density) !== parseFloat(k.process.sparse_infill_density)) x.push('Infill foizi mos emas');
  return x;
}
const vaqtUz = (v) => v.replace(/(\d+)d/, '$1 kun').replace(/(\d+)h/, '$1 soat').replace(/(\d+)m\b/, '$1 daq').replace(/\s*\d+s$/, '') || v;
async function kes(keyin = 'tayyor', avto = false) {
  if (kesilyapti) await kesilyapti;            // dvigatel bir vaqtda bitta ish qiladi
  let bosh; kesilyapti = new Promise((r) => { bosh = r; });
  try { await kesIsh(keyin, avto); } finally { kesilyapti = null; bosh(); }
}
async function kesIsh(keyin, avto) {
  clearTimeout(avtoT);
  const men = ++ish, k = konfig, u = [...ishlatilgan()].sort(), joy = nuqta, chg = ch, kop = u.length > 1, asosiy = uya, rang = [0, 1, 2, 3].map(uyaRangi);
  const f = async () => {
    const so = { printer: k.printer, process: k.process, filament: k.filament, uya: u[0], ikkiQavat: k.ikkiQavat, kop, surat: S.surat([140, 260]) };
    if (kop) {
      const j = minoraJoyi(u.length), h = hajmlar();
      so.process = { ...k.process, enable_prime_tower: '1', wipe_tower_x: [`${j[0] - SURILISH}`], wipe_tower_y: [`${j[1] - SURILISH}`], ...tozalashHajmi(rang, s.qolda.process) };
      so.filamentlar = rang.map((r, i) => ({ ...k.filament, name: `uya${i + 1}`, filament_colour: [r], default_filament_colour: [r] }));
      const pol = [...balandlik].sort((a, b) => a.z - b.z).filter((b) => b.z > 0 && b.z < chg.olcham[2]).map((b) => [b.z, b.uya]);
      await api('/api/model?tur=3mf', await uchmfYoz(h.p, h.l, h.b, pol, k.process.layer_height, h.x).arrayBuffer());
    } else await api('/api/model', stlYoz(joy));
    await api('/api/kes', JSON.stringify(so));
    const g = gcodeOqi(await api('/api/gcode', undefined, 'text'));
    return { g, x: solishtir(g, k, u, chg) };
  };
  const r = avto ? await f().catch((e) => xabar(e.message, true)) : await band('Tayyorlanmoqda…', f, true);
  if (men !== ish) return;                     // shu orada sozlama o'zgargan, keyingisi navbatda
  if (!r) { eskiYol = false; korinishQoy('model'); return; }
  const { g } = r, oldin = qs, oldinMax = qsMax; xatolar = r.x;
  const vaqt = g.cfg['estimated printing time (normal mode)'] || '', gr = parseFloat(g.cfg['total filament used [g]']);
  const st = /EXTRUDER_TEMP=(\d+).*BED_TEMP=(\d+)/.exec(g.buyruq.start) || [], almashish = g.buyruq.uyalar.filter((x, i, l) => i && l[i - 1] !== x).length;
  natija = { g, plastik: s.plastik, yaroqli: !xatolar.length, uyalar: u, almashish, vaqtUz: vaqtUz(vaqt), gramm: `${gr < 10 ? gr.toFixed(1) : Math.round(gr)} g`,
    chiqindi: Math.round(g.chiqindi * 2.405 * parseFloat(bir(k.filament.filament_density)) / 1000),
    izoh: `${g.cfg.filament_type.split(';')[0]}, soplo ${st[1]}°, stol ${st[2]}°, ${g.qatlam.length} qatlam`,
    ichiIzoh: parseFloat(k.process.sparse_infill_density) === 0 ? 'Toʻldirish 0%: detal ichi boʻsh' : infillQatlami(g) ? '' : 'Bu detalda infill yoʻq: yupqa joylari devor bilan toʻlgan' };
  natija.fayl = `${nom.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'model'}_${PLASTIK[s.plastik].nom}${kop ? `_${u.length}rang` : ''}_${vaqt.replace(/\s*\d+s$/, '').replace(/\s/g, '') || vaqt.replace(/\s/g, '')}.gcode`;
  S.yol(g.seg); qsMax = g.qatlam.length; qs = avto && qsMax === oldinMax ? Math.min(oldin, qsMax) : qsMax;
  eskiYol = false; if (!avto || qsMax !== oldinMax) korinish = 'model';
  korinishQoy(keyin);
  if (!avto) oynaga({ tayyor: true });
}

// ---------- Mac oynasidan buyruqlar ----------
const TANLOV = ['plastik', 'sifat', 'tayanch', 'hoshiya'];
function buyruq(b, v) {
  if (TANLOV.includes(b)) return ozgart(() => {
    s[b] = v; if (GURUH[b]) tozala(b);
    if (b === 'sifat') { s.foiz = null; tozala('foiz'); }
    if (b === 'plastik') uyaQolda = false;
  });
  switch (b) {
    case 'tezlik': case 'foiz': case 'naqsh': return ozgart(() => { s[b] = v; tozala(b); });
    case 'soplo': return gradus(SOPLO, 170, 300, v);
    case 'stol': return gradus(STOL, 0, 100, v);
    case 'qiymat': return qiymatQoy(v);
    case 'och': return modellarni(() => api('/api/och', ''));
    case 'mutanosib': mutanosib = v; return kor();
    case 'qalam': qalam = { ...qalam, ...v }; return kor();
    case 'uyalar': // printerdan: [{tur, rang}] yoki null
      if (JSON.stringify(v) === JSON.stringify(uyalar)) return;
      uyalar = v; uyaTanla(); if (natija) S.ipRang(korinish === 'ichi'); return kor();
    case 'uya': uyaQolda = true; if (uya !== v) { uya = v; natijaTozala(); rangKor(); } return kor();
  }
  if (!xom) return ['kes', 'model', 'tayyor', 'ichi', 'qara', 'yotqiz', 'yuza', 'boya', 'x', 'y', 'z'].includes(b) ? xabar('Avval detal faylini oching') : undefined;
  if (['x', 'y', 'z', 'yotqiz', 'yuza', 'boya', 'orqaga'].includes(b) && korinish !== 'model') korinishQoy('model');
  switch (b) {
    case 'orqaga': return orqaga();
    case 'yotqiz': rejimQoy(null); return yotqiz();
    case 'yuza': return rejimQoy(rejim === 'yotqiz' ? null : 'yotqiz');
    case 'boya':
      if (rejim !== 'boya' && qalam.uya === uya) qalam.uya = [1, 2, 3].map((i) => (uya + i) % 4).find((i) => !uyalar || mos(uyalar[i].tur)) ?? (uya + 1) % 4; // asosiydan boshqa rang tayyor tursin
      return rejimQoy(rejim === 'boya' ? null : 'boya');
    case 'x': return bur([1, 0, 0], 90);
    case 'y': return bur([0, 1, 0], 90);
    case 'z': return bur([0, 0, 1], v ?? 45);
    case 'olcham': return olchamQoy(v.oq, v.qiymat);
    case 'qismUya': return rangOzgar(() => { const x = qismlar[v.qism]; x.uya = v.uya < 0 ? null : v.uya; });
    case 'balandlik': return rangOzgar(() => { balandlik = v.filter((x) => x.z > 0).slice(0, 8).sort((a, c) => a.z - c.z); });
    case 'rangTozala': return rangOzgar(() => { boyoq = new Uint8Array(boyoq.length); xomBoyoq = new Map(); balandlik = []; qismlar.forEach((x) => { x.uya = null; }); });
    case 'kes': if (!natija && !ogohlar().some((x) => x[1])) return kes(); return;
    case 'model': return korinishQoy('model');
    case 'tayyor': case 'ichi': if (natija) return korinishQoy(b); if (!ogohlar().some((x) => x[1])) return kes(b); return kor();
    case 'qatlam': if (natija) { qs = Math.min(qsMax, Math.max(1, Math.round(v))); qatlamKor(); } return kor();
    case 'kesim': if (natija) { kesim = v; qatlamKor(); } return kor();
    case 'tur': yoqilgan[v.n] = v.yoq; S.ipYoq(v.n, v.yoq); return kor();
    case 'qara': return qara();
    case 'tepa': return tomondan(0, -0.001, 1);
    case 'old': return tomondan(0, -1, 0.06);
    case 'yon': return tomondan(1, 0, 0.06);
  }
}

// ---------- Ishga tushirish ----------
const yukla = async (l) => Object.fromEntries(await Promise.all(l.map(async (k) => [k, await api(`/profil/${k}.json`)])));
const [pr, si, pl, sz] = await Promise.all([api('/profil/printer.json'), yukla(Object.keys(SIFAT)), yukla(Object.keys(PLASTIK)), api('/api/sozlama').catch(() => ({}))]);
prof = { printer: pr, sifat: si, plastik: pl };
s = { ...s, ...sz, qolda: { process: {}, printer: {}, ...sz.qolda, filament: { ...s.qolda.filament, ...sz.qolda?.filament } } };
delete s.printer; // printer manzili endi alohida saqlanadi (printer.swift)
S.fon(qorongi.matches); hajm(); qara(); S.ipRang(false); sozlamaKor();
window.slicer = { buyruq, royxat: () => JSON.stringify(royxat()), kes, ochYol: (y) => modellarni(() => api(`/api/och?${q({ yol: y })}`, '')),
  sinov: () => ({ s, konfig, natija, tah, ch, uya, uyalar, qismlar, boyoq, holat, ozgart, api, boya, S, hajmlar, ogohlar, INFILL }) };
const juft = (o) => Object.entries(o).map(([k, v]) => [k, v.nom ?? v, v.izoh ?? '']);
oynaga({ tayyorman: { plastik: juft(PLASTIK), sifat: juft(SIFAT), naqsh: juft(INFILL) } });
