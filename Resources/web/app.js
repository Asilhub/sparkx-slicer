import * as THREE from 'three';
import { sahnaYasa } from '/web/sahna.js';
import { stlOqi, chegara, joyla, normal, tahlil, tekisTomon, stlYoz } from '/web/geom.js';
import { gcodeOqi, TURLAR } from '/web/gcode.js';
import { PLASTIK, SIFAT, INFILL, SOPLO, STOL, GURUH, BOSHLANGICH, BOLIM, YASHIRIN, bir, yig } from '/web/sozlama.js';

const $ = (id) => document.getElementById(id);
const el = (teg, xos = {}, ...bola) => { const e = Object.assign(document.createElement(teg), xos); e.append(...bola); return e; };
const STOL_MM = 260, BALAND = 255;

async function api(yol, tana, tur = 'json') {
  const r = await fetch(yol, tana === undefined ? {} : { method: 'POST', body: tana });
  if (!r.ok) { let x; try { x = (await r.json()).xato; } catch { /* json emas */ } throw new Error(x || `Xatolik ${r.status}`); }
  return r[tur]();
}
const q = (o) => new URLSearchParams(o).toString().replace(/\+/g, '%20');

// ---------- Holat ----------
let prof, s = structuredClone(BOSHLANGICH);
let xom = null, nom = '', q0 = new THREE.Quaternion(), olchov = [1, 1, 1], tarix = [];
let nuqta = null, tah = null, ch = null, konfig = null;
let natija = null, korinish = 'model', uya = 0, uyaQolda = false, uyalar = null, prHolat = null, ish = 0;
let eskiYol = false, avtoT = 0, kesilyapti = null;   // eskiYol: ekranda oldingi kesish turibdi, yangisi tayyorlanmoqda

// ---------- 3D sahna ----------
const canvas = $('c');
const S = sahnaYasa(canvas), { kam, modelM } = S;
const qorongi = matchMedia('(prefers-color-scheme: dark)');
qorongi.addEventListener('change', () => S.fon(qorongi.matches));
const hajm = () => S.hajm(canvas.parentElement.clientWidth, canvas.parentElement.clientHeight);
new ResizeObserver(hajm).observe(canvas.parentElement);
function qara() {
  const o = ch ? ch.olcham : [STOL_MM, STOL_MM, 0];
  const r = Math.max(45, Math.hypot(...o) / 2) / Math.sin(15 * Math.PI / 180) * (kam.aspect < 1 ? 1 / kam.aspect : 1);
  S.boshqar.target.set(130, 130, ch ? o[2] / 2 : 0);
  kam.position.copy(S.boshqar.target).add(new THREE.Vector3(-0.5, -0.95, 0.72).normalize().multiplyScalar(r * (ch ? 1.12 : 0.86)));
  S.boshqar.update(); S.chiz();
}
const ishRangi = () => (prHolat?.cfs && uyalar?.[uya].tur ? uyalar[uya].rang : '#cfd2d6');

function qatlamKor() {
  const n = +$('qs').value, g = natija.g, z = g.z[n - 1] ?? 0, oxir = n >= g.qatlam.length;
  S.yolSon(oxir ? g.seg.length / 8 : g.qatlam[n], z, korinish === 'ichi' && +$('kesim').value ? ch.min[1] + ch.olcham[1] * $('kesim').value / 100 : 0);
  S.arvoh.visible = korinish === 'ichi' && !oxir && +$('kesim').value === 0;
  $('qn').textContent = `${n}/${g.qatlam.length}`; $('qz').textContent = `${z.toFixed(2)} mm`;
}
// Infill eng yaxshi ko'rinadigan qatlam: o'rtaga yaqin va infilli ko'p
function infillQatlami(g) {
  const uz = new Float64Array(g.qatlam.length);
  for (let q = 0; q < uz.length; q++) for (let i = g.qatlam[q] * 8, e = (g.qatlam[q + 1] ?? g.seg.length / 8) * 8; i < e; i += 8)
    if (g.seg[i + 7] === 3) uz[q] += Math.hypot(g.seg[i + 2] - g.seg[i], g.seg[i + 3] - g.seg[i + 1]);
  const max = Math.max(...uz); if (max < 5) return 0;
  let eng = 0;
  uz.forEach((v, q) => { if (v > max * 0.6 && (!eng || Math.abs(q - uz.length / 2) < Math.abs(eng - 1 - uz.length / 2))) eng = q + 1; });
  return eng;
}
function korinishQoy(v) {
  const eski = korinish;
  korinish = natija || eskiYol ? v : 'model';
  const m = korinish === 'model';
  modelM.visible = !!xom && m; S.yolKor(!m); S.arvoh.visible = false;
  $('qatlamPanel').hidden = m; $('pastki').hidden = korinish !== 'ichi'; $('asbob').hidden = !xom || !m;
  belgila('korinish', korinish);
  $('korinish').querySelectorAll('button').forEach((b) => { b.disabled = b.dataset.v !== 'model' && !natija; });
  if (!m && natija) {
    S.ipRang(korinish === 'ichi');
    if (eski !== korinish) { $('kesim').value = 0; $('qs').value = (korinish === 'ichi' && infillQatlami(natija.g)) || natija.g.qatlam.length; }
    qatlamKor();
  } else S.soya();
}

// ---------- Xabarlar ----------
let xabarT = 0;
function xabar(m, { xato = false, tugma = null } = {}) {
  const x = $('xabar'); clearTimeout(xabarT);
  x.className = xato ? 'xato' : ''; x.replaceChildren(m); x.hidden = false;
  if (tugma) x.append(el('button', { textContent: tugma[0], onclick: () => { x.hidden = true; tugma[1](); } }));
  xabarT = setTimeout(() => { x.hidden = true; }, xato ? 12000 : 6000);
}
async function band(matn, f, toxtaydi = false) {
  $('toxtat').hidden = !toxtaydi;
  $('kutish').querySelector('b').textContent = matn; $('kutish').hidden = false;
  const t0 = Date.now(), soat = setInterval(() => { const n = Math.round((Date.now() - t0) / 1000); if (n >= 5) $('kutish').querySelector('b').textContent = `${matn} ${n} s${toxtaydi && n >= 15 ? ', murakkab detal, biroz kuting' : ''}`; }, 1000);
  try { return await f(); } catch (e) { xabar(e.message, { xato: true }); } finally { clearInterval(soat); $('kutish').hidden = true; }
}
// tugmalar: [[yozuv, qiymat, sinf]]; tanlangan qiymatni yoki null qaytaradi
function sora(sarlavha, tana, tugmalar) {
  const d = $('sorov');
  d.querySelector('h2').textContent = sarlavha;
  d.querySelector('.tana').replaceChildren(...tana.map((t) => (typeof t === 'string' ? el('p', { textContent: t }) : t)));
  return new Promise((ok) => {
    let v = null;
    d.querySelector('.tugmalar').replaceChildren(...tugmalar.map(([y, qiy, sinf]) => el('button', { textContent: y, className: sinf || '', onclick: () => { v = qiy; d.close(); } })));
    d.onclose = () => ok(v);
    d.showModal();
  });
}

// ---------- Model ----------
async function modellarni(f) {
  const r = await band('Model oʻqilmoqda…', f);
  if (!r?.modellar.length) return;
  let m = r.modellar[0];
  if (r.modellar.length > 1) {
    const id = await sora('Qaysi detal?', ['Bu faylda bir nechta detal bor. Hozircha bittadan kesiladi.'], r.modellar.map((x) => [x.nom, x.id]));
    m = r.modellar.find((x) => x.id === id);
    if (!m) return;
  }
  await band('Model oʻqilmoqda…', async () => modelQoy(stlOqi(await api(`/api/stl?${q({ id: m.id })}`, undefined, 'arrayBuffer')), m.nom));
}
function modelQoy(p, n) {
  xom = p; nom = n; q0 = new THREE.Quaternion(); olchov = [1, 1, 1]; tarix = [];
  $('bosh').hidden = true; $('tepa').hidden = false; $('nom').textContent = n; api(`/api/nom?${q({ nom: n })}`, '').catch(() => {});
  yangila();
  const t = tekisTomon(nuqta);
  if (t.kerak) { pastga(t.eng.d); xabar('Detalni eng yaxshi yotadigan tomoniga burdim', { tugma: ['Asliga qaytarish', orqaga] }); }
  qara();
}
const matritsa = () => { // avval o'lcham (model o'qlarida), keyin burish
  const e = new THREE.Matrix4().makeRotationFromQuaternion(q0).multiply(new THREE.Matrix4().makeScale(...olchov)).elements;
  return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
};
function yangila() { // model yoki sozlama o'zgardi: eski kesish endi yaroqsiz
  if (xom) {
    nuqta = joyla(xom, matritsa()); ch = chegara(nuqta); tah = tahlil(nuqta);
    S.model(nuqta); eskiYol = false; korinish = 'model';
  }
  sozlamaKor();
}
function eslab() { tarix.push([q0.clone(), [...olchov]]); if (tarix.length > 50) tarix.shift(); }
function orqaga() { const t = tarix.pop(); if (t) { [q0, olchov] = t; yangila(); } }
function bur(o, daraja) { eslab(); q0.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...o), daraja * Math.PI / 180)).normalize(); yangila(); }
function pastga(d) { eslab(); q0.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...d).normalize(), new THREE.Vector3(0, 0, -1))).normalize(); yangila(); }

$('asbob').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.a;
  if (!a) return;
  if (a !== 'yuza') tanlash(false);
  if (a === 'yotqiz') { const t = tekisTomon(nuqta); if (t.eng && t.eng.d[2] > -0.9999) pastga(t.eng.d); else xabar(t.eng ? 'Detal allaqachon yaxshi yotibdi' : 'Tekis tomoni topilmadi, "Yuza tanlash"ni ishlating'); }
  else if (a === 'yuza') tanlash(!$('sahna').classList.contains('tanlash'));
  else if (a === 'orqaga') orqaga();
  else bur({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[a], a === 'z' ? 45 : 90);
});
function tanlash(y) { $('sahna').classList.toggle('tanlash', y); $('asbob').querySelector('[data-a=yuza]').classList.toggle('on', y); }
let bosildi = null;
canvas.addEventListener('pointerdown', (e) => { bosildi = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!$('sahna').classList.contains('tanlash') || !bosildi || Math.hypot(e.clientX - bosildi[0], e.clientY - bosildi[1]) > 4) return;
  const r = canvas.getBoundingClientRect(), nur = new THREE.Raycaster();
  nur.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), kam);
  const u = nur.intersectObject(modelM)[0];
  if (u) { pastga(normal(nuqta, u.faceIndex * 9).slice(0, 3)); tanlash(false); }
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') tanlash(false);
});

['ox', 'oy', 'oz', 'of'].forEach((id, k) => $(id).addEventListener('change', () => {
  const v = +$(id).value;
  if (!xom || !(v > 0)) return olchamKor();
  eslab();
  if (k === 3) olchov = [v / 100, v / 100, v / 100];
  else {
    const n = v / ch.olcham[k];
    if ($('mutanosib').checked) olchov = olchov.map((o) => o * n);
    else { // stol o'qi model o'qlaridan qaysi biriga to'g'ri kelsa, o'shani cho'zamiz
      const m = matritsa().slice(k * 3, k * 3 + 3).map(Math.abs), j = m.indexOf(Math.max(...m));
      if (m.some((x, i) => i !== j && x > 1e-3 * m[j])) { tarix.pop(); xabar('Qiya turgan detalning bitta tomonini choʻzib boʻlmaydi. Avval toʻgʻri buring.'); return olchamKor(); }
      olchov = olchov.map((o, i) => (i === j ? o * n : o));
    }
  }
  yangila();
}));
function olchamKor() {
  if (!ch) return;
  ['ox', 'oy', 'oz'].forEach((id, k) => { $(id).value = +ch.olcham[k].toFixed(2); });
  $('of').value = olchov.every((o) => Math.abs(o - olchov[0]) < 1e-9) ? +(olchov[0] * 100).toFixed(2) : '';
  $('olchamYozuv').textContent = ch.olcham.map((v) => v.toFixed(1)).join(' × ') + ' mm';
}

// ---------- Sozlamalar ----------
function belgila(id, v) { $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); }
let saqlaT = 0;
function saqlaSozlama() { clearTimeout(saqlaT); saqlaT = setTimeout(() => api('/api/sozlama', JSON.stringify(s)).catch((e) => xabar('Sozlama saqlanmadi: ' + e.message, { xato: true })), 250); }
const JOY = { tegish: 1e4, osilma: 0, balandlik: 1 };
function qoldaRoyxat() { const f = s.qolda.filament[s.plastik]; return { ...s.qolda.process, ...s.qolda.printer, ...f }; }

function sozlamaKor() {
  konfig = yig(prof, s, tah || JOY, ch?.olcham || [50, 50, 20]);
  natijaTozala();
  belgila('plastik', s.plastik); belgila('sifat', s.sifat); belgila('tayanch', s.tayanch); belgila('hoshiya', s.hoshiya);
  $('plastikOgoh').textContent = konfig.ogoh;
  $('soplo').value = parseInt(bir(konfig.filament.nozzle_temperature), 10); $('stol').value = parseInt(bir(konfig.filament.textured_plate_temp), 10);
  $('soplo').classList.toggle('oz', SOPLO[0] in s.qolda.filament[s.plastik]); $('stol').classList.toggle('oz', STOL[0] in s.qolda.filament[s.plastik]);
  $('tezlik').value = s.tezlik; $('tezlikN').textContent = `${s.tezlik}%`;
  const nq = konfig.process.sparse_infill_pattern;
  $('naqsh').querySelector('b').textContent = INFILL[nq] || nq; $('naqsh').querySelector('.rasm').style.setProperty('--m', `url(/web/infill/${nq}.svg)`); belgila('naqshlar', nq);
  const f = parseInt(konfig.process.sparse_infill_density, 10); $('foiz').value = f; $('foizN').textContent = `${f}%`;
  $('tayanchIzoh').textContent = xom ? konfig.izoh.tayanch : ''; $('hoshiyaIzoh').textContent = xom ? konfig.izoh.hoshiya : '';
  for (const p of document.querySelectorAll('.qolda')) {
    const k = GURUH[p.dataset.g].filter((x) => x in s.qolda.process);
    p.textContent = k.length ? 'Qoʻlda: ' + k.map((x) => `${x} = ${s.qolda.process[x]}`).join(', ') : '';
  }
  const n = Object.keys(qoldaRoyxat()).length; $('ozgarganN').textContent = n || '';
  $('olchamSec').hidden = !xom; olchamKor(); uyaKor(); ogohKor();
  $('kes').disabled = !xom || sigmaydi();
}
const sigmaydi = () => {
  if (!ch) return false;
  const h = konfig.process.brim_type === 'no_brim' ? 0 : +konfig.process.brim_width || 0;
  return ch.olcham[0] + 2 * h > STOL_MM || ch.olcham[1] + 2 * h > STOL_MM || ch.olcham[2] > BALAND;
};
function ogohKor(xatolar = []) {
  const l = xatolar.map((x) => [x, 1]);
  if (xom) {
    if (sigmaydi()) l.push([`Stolga sigʻmaydi. Eng koʻpi ${STOL_MM} × ${STOL_MM} × ${BALAND} mm, hoshiya bilan birga.`, 1]);
    if (Math.max(...ch.olcham) < 3) l.push(['Detal juda kichik. Oʻlchami dyuym yoki metrda boʻlishi mumkin, tekshiring.', 0]);
    if (tah.tegish < 5) l.push(['Detal stolga deyarli tegmaydi. "Yotqizish"ni bosing.', 1]);
  }
  $('ogohlar').replaceChildren(...l.map(([m, x]) => el('li', { textContent: m, className: x ? 'xato' : '' })));
}
function ozgart(f) { f(); saqlaSozlama(); sozlamaKor(); }
const tozala = (g) => GURUH[g].forEach((k) => delete s.qolda.process[k]);
for (const id of ['plastik', 'sifat', 'tayanch', 'hoshiya']) $(id).addEventListener('click', (e) => {
  const v = e.target.closest('button')?.dataset.v; if (!v) return;
  ozgart(() => {
    s[id] = v; if (GURUH[id]) tozala(id);
    if (id === 'sifat') { s.foiz = null; tozala('foiz'); }
    if (id === 'plastik') uyaQolda = false;
  });
});
$('tezlik').addEventListener('input', () => ozgart(() => { s.tezlik = +$('tezlik').value; tozala('tezlik'); }));
$('naqshlar').addEventListener('click', (e) => {
  const v = e.target.closest('button')?.dataset.v; if (!v) return;
  $('naqshlar').hidePopover(); ozgart(() => { s.naqsh = v; tozala('naqsh'); });
});
$('naqshlar').addEventListener('beforetoggle', (e) => { if (e.newState !== 'open') return; const r = $('naqsh').getBoundingClientRect(); $('naqshlar').style.top = `${Math.min(r.bottom + 6, innerHeight - 540)}px`; });
$('foiz').addEventListener('input', () => ozgart(() => { s.foiz = +$('foiz').value; tozala('foiz'); }));
for (const [id, kalit, a, b] of [['soplo', SOPLO, 170, 300], ['stol', STOL, 0, 100]]) $(id).addEventListener('change', () => {
  const v = Math.round(+$(id).value), f = s.qolda.filament[s.plastik];
  ozgart(() => {
    kalit.forEach((k) => delete f[k]);
    if ($(id).value !== '') { // bo'sh qoldirilsa profil qiymatiga qaytadi
      const x = Math.min(b, Math.max(a, v)), asl = yig(prof, s, tah || JOY, [50, 50, 20]).asl.filament;
      if (kalit.some((k) => +bir(asl[k]) !== x)) kalit.forEach((k) => { f[k] = `${x}`; });
    }
  });
});

// ---------- Hamma sozlamalar ----------
const matnga = (v) => (Array.isArray(v) ? (v.length === 1 ? String(v[0]) : JSON.stringify(v)) : String(v ?? ''));
const matndan = (m, asl) => { if (!Array.isArray(asl)) return m; if (asl.length === 1) return [m]; const v = JSON.parse(m); if (!Array.isArray(v)) throw new Error(); return v; };
function qoldaJoy(tur) { return tur === 'filament' ? s.qolda.filament[s.plastik] : s.qolda[tur]; }
function royxatKor() {
  const qid = $('qidir').value.trim().toLowerCase(), faqat = $('faqatOz').checked, kor = [], bor = new Set();
  const bolimlar = BOLIM.map(([n, t, k]) => [n, t, Object.entries(k)]);
  for (const [, t, k] of bolimlar) k.forEach(([x]) => bor.add(t + x));
  for (const [t, n] of [['process', 'Boshqa: chop etish'], ['filament', 'Boshqa: plastik'], ['printer', 'Boshqa: printer']])
    bolimlar.push([n, t, Object.keys(konfig[t]).filter((k) => !bor.has(t + k) && !YASHIRIN.has(k)).sort().map((k) => [k, k.replaceAll('_', ' ')])]);
  for (const [n, t, kalitlar] of bolimlar) {
    const joy = qoldaJoy(t), qat = [];
    for (const [k, y] of kalitlar) {
      if (!(k in konfig[t]) || (faqat && !(k in joy)) || (qid && !`${k} ${k.replaceAll('_', ' ')} ${y} ${n}`.toLowerCase().includes(qid))) continue;
      const asl = konfig.asl[t][k], v = matnga(konfig[t][k]), oz = k in joy;
      const inp = k === 'sparse_infill_pattern' ? el('select', {}, ...Object.entries(INFILL).map(([a, b]) => el('option', { value: a, textContent: b })))
        : el(/gcode/.test(k) || v.length > 60 ? 'textarea' : 'input', { spellcheck: false });
      if (inp.tagName === 'INPUT') inp.type = 'text';
      inp.value = v; inp.className = oz ? 'oz' : ''; inp.ariaLabel = y;
      const qaytar = el('button', { title: `Asliga qaytarish: ${matnga(asl).slice(0, 80)}`, disabled: !oz, onclick: () => { ozgart(() => delete joy[k]); royxatKor(); } }, el('i', { className: 'ph ph-arrow-counter-clockwise' }));
      inp.addEventListener('change', () => {
        try {
          const yangi = matndan(inp.value, asl);
          ozgart(() => { if (matnga(yangi) === matnga(asl)) delete joy[k]; else joy[k] = yangi; });
          const o = k in joy; inp.className = o ? 'oz' : ''; qaytar.disabled = !o;
        } catch { inp.value = matnga(konfig[t][k]); xabar('Bu qiymat roʻyxat koʻrinishida boʻlishi kerak', { xato: true }); }
      });
      qat.push(el('div', { className: 's' }, el('label', {}, y, el('small', { textContent: k })), inp, qaytar));
    }
    if (qat.length) kor.push(el('h3', { textContent: t === 'filament' ? `${n} (${PLASTIK[s.plastik].nom})` : n }), ...qat);
  }
  $('royxat').replaceChildren(...(kor.length ? kor : [el('p', { className: 'izoh', textContent: 'Hech narsa topilmadi' })]));
}
$('hammasi').onclick = () => { $('qidir').value = ''; $('faqatOz').checked = false; royxatKor(); $('hammasiD').showModal(); };
$('yopD').onclick = () => $('hammasiD').close();
$('qidir').oninput = $('faqatOz').onchange = royxatKor;

// ---------- Kesish ----------
function natijaTozala() {
  const korib = korinish !== 'model' && (natija || eskiYol);
  ish++; natija = null; clearTimeout(avtoT);
  $('natija').hidden = $('yakun').hidden = true; $('kes').hidden = false; $('ichiIzoh').textContent = '';
  if (korib && !sigmaydi()) { // qatlamlarga qarab turilgan bo'lsa, yangi sozlama bilan o'zi qayta kesadi
    eskiYol = true; $('yangilash').hidden = false; avtoT = setTimeout(() => kes(korinish, true), 450);
  } else { eskiYol = false; $('yangilash').hidden = true; korinishQoy('model'); }
}
// Gcode ichidagi haqiqiy qiymatlar so'ralgan bilan bir xilmi
function solishtir(g, k, u) {
  const x = [], c = g.cfg, son = (v) => parseFloat(bir(v));
  const st = /EXTRUDER_TEMP=(\d+).*BED_TEMP=(\d+)/.exec(g.buyruq.start);
  const T1 = son(k.filament.nozzle_temperature_initial_layer), B1 = son(k.filament.textured_plate_temp_initial_layer);
  const T = son(k.filament.nozzle_temperature), B = son(k.filament.textured_plate_temp);
  if (c.printer_model !== 'SPARKX i7') x.push(`Printer notoʻgʻri: ${c.printer_model}`);
  if (!st) x.push('Boshlangʻich buyruq topilmadi');
  else if (+st[1] !== T1 || +st[2] !== B1) x.push(`Gradus mos emas: faylda ${st[1]}°/${st[2]}°, soʻralgani ${T1}°/${B1}°`);
  if (g.buyruq.soplo.some((v) => v !== 0 && v !== T && v !== T1)) x.push('Faylda kutilmagan soplo gradusi bor');
  if (g.buyruq.stol.some((v) => v !== 0 && v !== B && v !== B1)) x.push('Faylda kutilmagan stol gradusi bor');
  if (g.buyruq.uya !== u) x.push('CFS uyasi faylga notoʻgʻri yozildi');
  if (!g.seg.length) x.push('Faylda chop etiladigan narsa yoʻq');
  else if (g.chegara[0] < 0 || g.chegara[1] < 0 || g.chegara[2] > STOL_MM || g.chegara[3] > STOL_MM) x.push('Yoʻl stoldan chiqib ketadi');
  for (const a of ['layer_height', 'wall_loops', 'sparse_infill_pattern', 'enable_support', 'brim_type'])
    if (parseFloat(c[a]) !== parseFloat(k.process[a]) && c[a] !== String(k.process[a])) x.push(`${a}: faylda ${c[a]}, soʻralgani ${k.process[a]}`);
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
  const men = ++ish, k = konfig, u = uya, joy = nuqta;
  const f = async () => {
    await api('/api/model', stlYoz(joy));
    await api('/api/kes', JSON.stringify({ printer: k.printer, process: k.process, filament: k.filament, uya: u, ikkiQavat: k.ikkiQavat }));
    const g = gcodeOqi(await api('/api/gcode', undefined, 'text'));
    return { g, xatolar: solishtir(g, k, u) };
  };
  const r = avto ? await f().catch((e) => xabar(e.message, { xato: true })) : await band('Kesilmoqda…', f, true);
  if (men !== ish) return;                     // shu orada sozlama o'zgargan, keyingisi navbatda
  $('yangilash').hidden = true;
  if (!r) { eskiYol = false; korinishQoy('model'); return; }
  const { g, xatolar } = r, oldin = +$('qs').value, oldinMax = +$('qs').max;
  const vaqt = g.cfg['estimated printing time (normal mode)'] || '', gr = parseFloat(g.cfg['total filament used [g]']);
  natija = { g, uya: u, plastik: s.plastik, vaqt, yaroqli: !xatolar.length };
  natija.fayl = `${nom.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'model'}_${PLASTIK[s.plastik].nom}_${vaqt.replace(/\s*\d+s$/, '').replace(/\s/g, '') || vaqt.replace(/\s/g, '')}.gcode`;
  S.rang(ishRangi()); S.yol(g.seg);
  $('qs').max = g.qatlam.length;   // avval max, aks holda qiymat 100 da qoladi
  $('qs').value = avto && g.qatlam.length === oldinMax ? oldin : g.qatlam.length;
  $('vaqt').textContent = vaqtUz(vaqt); $('gramm').textContent = `${gr < 10 ? gr.toFixed(1) : Math.round(gr)} g`;
  const st = /EXTRUDER_TEMP=(\d+).*BED_TEMP=(\d+)/.exec(g.buyruq.start) || [];
  $('haqiqiy').textContent = `Faylda: ${g.cfg.filament_type}, soplo ${st[1]}°, stol ${st[2]}°, ${g.qatlam.length} qatlam`;
  $('natija').hidden = $('yakun').hidden = false; $('kes').hidden = true; $('chop').disabled = !natija.yaroqli;
  $('ichiIzoh').textContent = parseFloat(k.process.sparse_infill_density) === 0 ? 'Toʻldirish 0%: detal ichi boʻsh'
    : infillQatlami(g) ? '' : 'Bu detalda infill yoʻq: yupqa joylari devor bilan toʻlgan';
  ogohKor(xatolar);
  eskiYol = false; if (!avto || g.qatlam.length !== oldinMax) korinish = 'model';
  korinishQoy(keyin);
  if (!avto) oynaga('tayyor');
}
$('kes').onclick = () => kes();
$('qs').oninput = $('kesim').oninput = () => { if (natija) qatlamKor(); };
$('ichiBtn').onclick = () => { if (!xom) xabar('Avval detal faylini oching'); else if (natija) korinishQoy('ichi'); else if (!$('kes').disabled) kes('ichi'); };
$('korinish').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (v) korinishQoy(v); });

// ---------- Printer ----------
const rangi = (c) => { const m = /([0-9a-f]{6})$/i.exec(c || ''); return m ? `#${m[1]}` : '#888'; };
let ws = null;
function cfsUlan(manzil) { // Creality holat kanali, faqat o'qiydi
  if (ws) return;
  ws = new WebSocket(`ws://${manzil}:9999`);
  ws.onopen = () => ws.send('{"method":"get","params":{"boxsInfo":1}}');
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    const b = m.boxsInfo?.materialBoxs?.find((x) => x.type === 0 && +x.state === 1);
    if (!b) return;
    uyalar = [0, 1, 2, 3].map((i) => { const x = b.materials?.find((y) => y.id === i); return { tur: +x?.state ? x.type || '' : '', rang: rangi(x?.color) }; });
    ws.close(); uyaKor();
  };
  ws.onclose = () => { ws = null; };
}
const mos = (tur) => tur.toUpperCase().startsWith(PLASTIK[s.plastik].nom);
function uyaKor() {
  const bor = !!prHolat?.cfs; $('uyaQator').hidden = !bor;
  const eski = uya;
  if (!bor) uya = 0;
  else if (!uyaQolda) uya = Math.max(0, uyalar ? uyalar.findIndex((x) => mos(x.tur)) : 0);
  S.rang(ishRangi()); if (natija) S.ipRang(korinish === 'ichi'); else S.chiz();
  if (uya !== eski && natija) natijaTozala();
  if (!bor) return;
  $('uya').replaceChildren(...[0, 1, 2, 3].map((i) => {
    const x = uyalar?.[i], nuq = el('i'); nuq.style.background = x?.tur ? x.rang : 'transparent';
    return el('button', { className: i === uya ? 'on' : '', title: x?.tur || 'Boʻsh', onclick: () => { uyaQolda = true; if (uya !== i) { uya = i; natijaTozala(); } uyaKor(); } }, nuq, `${'ABCD'[i]} ${x?.tur || '–'}`);
  }));
  $('uyaIzoh').textContent = uyalar && !mos(uyalar[uya].tur) ? `CFS qutisida ${PLASTIK[s.plastik].nom} topilmadi, uyani tekshiring` : '';
  $('uyaIzoh').classList.toggle('ogoh', true);
}
$('manzilBtn').onclick = () => { $('manzil').value = s.printer || ''; $('manzilD').returnValue = ''; $('manzilD').showModal(); $('manzil').select(); };
$('manzilD').onclose = async () => {
  if ($('manzilD').returnValue !== 'ok') return;
  const m = $('manzil').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (m && !/^[\w.-]+(:\d+)?$/.test(m)) return xabar('Manzil notoʻgʻri. Masalan: 192.168.1.50', { xato: true });
  s.printer = m; clearTimeout(saqlaT); uyalar = null;
  await api('/api/sozlama', JSON.stringify(s)); $('printer').textContent = 'Ulanmoqda…'; printerKor();
};
async function printerKor() {
  try {
    prHolat = await api('/api/printer');
    $('printer').textContent = !prHolat.tayyor ? 'Printer hali tayyor emas'
      : prHolat.band ? `Printer band${prHolat.holat === 'paused' ? ' (pauzada)' : ''}: ${prHolat.fayl}` : 'Printer boʻsh';
    if (prHolat.cfs) cfsUlan(prHolat.manzil);
  } catch (e) { prHolat = null; $('printer').textContent = /kiritilmagan/.test(e.message) ? 'Printer hali ulanmagan' : 'Printerga ulanib boʻlmadi'; }
  uyaKor();
}
$('chop').onclick = async () => {
  await printerKor();
  if (!natija) return;
  if (!prHolat?.tayyor) return xabar('Printer tayyor emas yoki ulanmagan. Faylni saqlab qoʻyishingiz mumkin.', { xato: true });
  if (prHolat.band) return xabar(`Printer band: ${prHolat.fayl}. Avval oʻsha ish tugasin.`, { xato: true });
  const n = natija;
  const tana = [`${n.fayl}`, 'Stol boʻsh va tozami? Oldingi detal qolgan boʻlsa, avval oling.'];
  if (prHolat.cfs && uyalar && !mos(uyalar[n.uya].tur)) tana.push(`Diqqat: ${'ABCD'[n.uya]} uyasida ${uyalar[n.uya].tur || 'plastik koʻrinmayapti'}, fayl esa ${PLASTIK[n.plastik].nom} uchun.`);
  const v = await sora('Printerga yuboramizmi?', tana, [['Tez chop', 'tez', 'asosiy'], ['Toʻliq tayyorgarlik bilan chop', 'toliq'], ['Faqat joʻnatish, chop boshlanmaydi', 'jonat'], ['Bekor qilish', null, 'xavfli']]);
  if (!v || natija !== n) return;
  const ok = await band('Printerga yuborilmoqda…', () => api(`/api/yubor?${q({ nom: n.fayl, boshla: v === 'jonat' ? 0 : 1, tez: v === 'tez' ? 1 : 0 })}`, ''));
  if (ok) { xabar(v === 'jonat' ? 'Fayl printerga joʻnatildi' : 'Chop boshlandi'); printerKor(); }
};
$('saqla').onclick = async () => { const r = await band('Saqlanmoqda…', () => api(`/api/saqla?${q({ nom: natija.fayl })}`, '')); if (r?.ok) xabar('Saqlandi'); };

// ---------- Fayl ochish ----------
const och = () => modellarni(() => api('/api/och', ''));
$('toxtat').onclick = () => api('/api/toxtat', '');
$('ochBtn').onclick = $('ochBtn2').onclick = och;
// ---------- Ishga tushirish ----------
$('plastik').append(...Object.entries(PLASTIK).map(([k, v]) => { const b = el('button', { title: v.izoh }, v.nom); b.dataset.v = k; return b; }));
$('sifat').append(...Object.entries(SIFAT).map(([k, v]) => { const b = el('button', {}, v.nom, el('small', { textContent: v.izoh })); b.dataset.v = k; return b; }));
$('naqshlar').append(...Object.entries(INFILL).map(([k, v]) => { const r = el('span', { className: 'rasm' }), b = el('button', {}, r, v); r.style.setProperty('--m', `url(/web/infill/${k}.svg)`); b.dataset.v = k; return b; }));
$('turlar').append(...TURLAR.map(([n, r], i) => {
  const c = el('input', { type: 'checkbox', checked: true, onchange: () => S.ipYoq(i, c.checked) });
  const l = el('label', {}, c, n); l.style.setProperty('--r', r); return l;
}));

const yukla = async (l) => Object.fromEntries(await Promise.all(l.map(async (k) => [k, await api(`/profil/${k}.json`)])));
const [pr, si, pl, sz] = await Promise.all([api('/profil/printer.json'), yukla(Object.keys(SIFAT)), yukla(Object.keys(PLASTIK)), api('/api/sozlama').catch(() => ({}))]);
prof = { printer: pr, sifat: si, plastik: pl };
s = { ...s, ...sz, qolda: { process: {}, printer: {}, ...sz.qolda, filament: { ...s.qolda.filament, ...sz.qolda?.filament } } };
S.fon(qorongi.matches); hajm(); qara(); sozlamaKor(); printerKor();
setInterval(() => { if (!document.hidden) printerKor(); }, 10000);
// Tepadagi bo'sh joydan oynani surish
const oynaga = (m) => window.webkit?.messageHandlers.oyna.postMessage(m);
document.addEventListener('mousedown', (e) => { if (e.button === 0 && e.target.classList.contains('sur')) oynaga(e.detail === 2 ? 'katta' : 'sur'); });

const tizim = await api('/api/tizim');
$('orcaYoq').hidden = tizim.orca; $('orcaBtn').onclick = () => api('/api/orcasayt', '');
$('oxirgi').hidden = !tizim.oxirgi.length;
$('oxirgi').append(...tizim.oxirgi.map((x) => el('button', { title: x.yol, onclick: () => window.slicer.ochYol(x.yol) }, el('i', { className: 'ph ph-cube' }), el('span', { textContent: x.nom }))));

// ---------- Yangilanish ----------
async function yangilanishKor(ozi) {
  try {
    const y = await api('/api/yangisi');
    $('yangi').hidden = !y.bor; $('yangi').title = y.izoh; $('yangi').querySelector('span').textContent = `${y.versiya} versiyaga yangilash`;
    if (!ozi) xabar(y.bor ? `Yangi versiya bor: ${y.versiya}. ${y.izoh}` : `Sizda eng yangi versiya: ${y.versiya}`);
  } catch (e) { if (!ozi) xabar(e.message, { xato: true }); }
}
$('yangi').onclick = () => { if ($('kutish').hidden && !kesilyapti) band('Yangilanmoqda, ilova oʻzi qayta ochiladi', () => api('/api/yangilan', '')); };
if (!tizim.sinov) { yangilanishKor(true); setInterval(() => yangilanishKor(true), 6 * 3600e3); }

function tomondan(x, y, z) {
  const d = kam.position.distanceTo(S.boshqar.target);
  kam.position.copy(S.boshqar.target).add(new THREE.Vector3(x, y, z).normalize().multiplyScalar(d)); S.boshqar.update(); S.chiz();
}
// Menyu buyruqlari (main.swift)
function buyruq(b) {
  if (b === 'orqaga' && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'range') return document.execCommand('undo');
  if (!$('kutish').hidden || document.querySelector('dialog[open]')) return;
  if (b === 'och') return och();
  if (b === 'yangilash') return yangilanishKor(false);
  if (b === 'printer') return $('manzilBtn').click();
  if (b === 'sozlamalar') return $('hammasi').click();
  if (!xom) return xabar('Avval detal faylini oching');
  const kerak = (id) => (natija ? $(id).click() : xabar('Avval detalni kesing'));
  if (['x', 'y', 'z', 'yotqiz', 'yuza', 'orqaga'].includes(b)) { if (korinish !== 'model') korinishQoy('model'); $('asbob').querySelector(`[data-a=${b}]`).click(); }
  else if (b === 'kes') { if (!natija && !$('kes').disabled) kes(); }
  else if (b === 'saqla') kerak('saqla');
  else if (b === 'chop') { if (natija?.yaroqli) $('chop').click(); else xabar('Avval detalni kesing'); }
  else if (b === 'model' || natija) { if (['model', 'tayyor', 'ichi'].includes(b)) korinishQoy(b); }
  else if (['tayyor', 'ichi'].includes(b) && !$('kes').disabled) kes(b);
  if (b === 'qara') qara();
  if (b === 'tepa') tomondan(0, -0.001, 1);
  if (b === 'old') tomondan(0, -1, 0.06);
  if (b === 'yon') tomondan(1, 0, 0.06);
}
window.slicer = { och, kes, buyruq, ochYol: (y) => modellarni(() => api(`/api/och?${q({ yol: y })}`, '')),
  sinov: () => ({ s, konfig, natija, tah, ch, uya, uyalar, prHolat, ozgart, bur, orqaga, api, INFILL, solishtir }) };
oynaga('tayyorman');
