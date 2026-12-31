// Slicer sozlamalari: profil + ilova qarorlari + foydalanuvchi o'zgartirganlari -> Orca uchun yakuniy qiymatlar.

export const PLASTIK = {
  pla: { nom: 'PLA', izoh: 'Oddiy, oson' },
  petg: { nom: 'PETG', izoh: 'Mustahkam' },
  tpu: { nom: 'TPU', izoh: 'Yumshoq' },
  abs: { nom: 'ABS', izoh: 'Issiqqa chidamli' },
};
export const SIFAT = {
  tez: { nom: 'Tez', izoh: '0.28 mm' },
  oddiy: { nom: 'Oddiy', izoh: '0.20 mm' },
  chiroyli: { nom: 'Chiroyli', izoh: '0.12 mm' },
  mustahkam: { nom: 'Mustahkam', izoh: '5 devor' },
};
export const INFILL = {
  gyroid: 'Gyroid (toʻlqin)', crosshatch: 'Kesishma chiziq', grid: 'Katak', cubic: 'Kub', adaptivecubic: 'Moslashuvchan kub',
  honeycomb: 'Asalari uyasi', '3dhoneycomb': '3D asalari uyasi', triangles: 'Uchburchak', 'tri-hexagon': 'Uchburchak va oltiburchak',
  zigzag: 'Zigzag', line: 'Chiziq', concentric: 'Ichma-ich', lightning: 'Yashin (eng kam plastik)', supportcubic: 'Tayanch kub',
};

// Zavod profilidan farqlar. PLA: stol 65° (printerdagi pla_bed ham shu), shamol 4-qatlamdan kuchayadi.
// PETG: foydalanuvchining tugagan ishlaridagi qiymatlar (250°/100°).
const stol = (v) => Object.fromEntries(['textured_plate_temp', 'hot_plate_temp', 'cool_plate_temp', 'eng_plate_temp']
  .flatMap((k) => [[k, `${v}`], [`${k}_initial_layer`, `${v}`]]));
const MATERIAL = {
  pla: { ...stol(65), close_fan_the_first_x_layers: '2', full_fan_speed_layer: '5' },
  petg: { ...stol(100) },
  tpu: {}, abs: {},
};
const PLASTIK_OGOH = { abs: 'Printer ochiq turi, ABS qiyshayishi va yorilishi mumkin.' };

export const SOPLO = ['nozzle_temperature', 'nozzle_temperature_initial_layer'];
export const STOL = Object.keys(stol(0));
const TEZLIK = ['outer_wall_speed', 'inner_wall_speed', 'sparse_infill_speed', 'internal_solid_infill_speed', 'top_surface_speed', 'gap_infill_speed', 'support_speed', 'support_interface_speed'];
// Paneldagi har bir tanlov qaysi kalitlarni boshqaradi
export const GURUH = {
  naqsh: ['sparse_infill_pattern'], foiz: ['sparse_infill_density'], tayanch: ['enable_support', 'support_type', 'bridge_no_support'],
  hoshiya: ['brim_type', 'brim_width', 'brim_object_gap'], tezlik: TEZLIK,
};

export const BOSHLANGICH = { plastik: 'pla', sifat: 'oddiy', naqsh: 'gyroid', foiz: null, tayanch: 'avto', hoshiya: 'avto', tezlik: 100,
  qolda: { process: {}, printer: {}, filament: { pla: {}, petg: {}, tpu: {}, abs: {} } } };

export const bir = (v) => (Array.isArray(v) ? v[0] : v);

export function hoshiyaQarori(plastik, a, o) {
  const uzun = Math.max(o[0], o[1]);
  if (plastik === 'abs') return { mm: 10, sabab: 'ABS qiyshayishga moyil' };
  if (plastik === 'pla') return { mm: uzun >= 40 ? 8 : 5, sabab: 'PLA chetidan koʻtarilmasin' };
  if (a.tegish < 150) return { mm: 5, sabab: 'stolga tegadigan joyi kichik' };
  if (o[2] > 4 * Math.min(o[0], o[1])) return { mm: 6, sabab: 'detal baland va ingichka' };
  if (plastik === 'petg' && uzun >= 80) return { mm: 5, sabab: 'detal uzun, cheti koʻtarilmasin' };
  return { mm: 0, sabab: 'detal oʻzi yaxshi yopishadi' };
}
export const tayanchKerak = (a) => a.osilma > 60;

// prof: {printer, sifat:{}, plastik:{}}; s: tanlovlar; a: tahlil; o: o'lcham
export function yig(prof, s, a, o) {
  const p = { ...prof.sifat[s.sifat] }, f = { ...prof.plastik[s.plastik], ...MATERIAL[s.plastik] }, m = { ...prof.printer };
  const izoh = {};
  p.flush_multiplier = '1';
  // Birinchi qatlam sekin: yaxshiroq yopishadi (zavodda 60 va 95)
  p.initial_layer_speed = '30'; p.initial_layer_infill_speed = '50';
  p.sparse_infill_pattern = s.naqsh;
  if (s.foiz !== null) p.sparse_infill_density = `${s.foiz}%`;
  const kerak = tayanchKerak(a);
  const bor = s.tayanch === 'avto' ? kerak : s.tayanch !== 'yoq';
  p.enable_support = bor ? '1' : '0';
  p.support_type = s.tayanch === 'oddiy' ? 'normal(auto)' : 'tree(auto)';
  if (s.tayanch === 'avto') p.bridge_no_support = '1';
  izoh.tayanch = s.tayanch === 'avto' ? (kerak ? 'Osilgan joyi bor, tayanch qoʻyiladi' : 'Kerak emas, qoʻyilmaydi')
    : s.tayanch === 'yoq' && kerak ? 'Osilgan joyi bor, tayanchsiz osilib qolishi mumkin' : '';
  const h = s.hoshiya === 'avto' ? hoshiyaQarori(s.plastik, a, o) : { mm: s.hoshiya === 'bor' ? 8 : 0, sabab: '' };
  p.brim_type = h.mm ? 'outer_only' : 'no_brim'; p.brim_width = `${h.mm}`;
  const yopishgan = s.plastik === 'pla' && h.mm > 0;   // PLA cheti eng oson koʻtariladi: hoshiya detalga yopishadi va 2 qatlam boʻladi
  if (yopishgan) p.brim_object_gap = '0';
  izoh.hoshiya = (s.hoshiya === 'avto' ? `${h.mm ? `${h.mm} mm` : 'Yoʻq'}: ${h.sabab}. ` : '') + (yopishgan ? 'Detalga yopishgan, 2 qatlam. Chop tugagach pichoq bilan kesib olinadi.' : '');
  if (s.tezlik !== 100) for (const k of TEZLIK) if (/^\d+(\.\d+)?$/.test(p[k])) p[k] = `${Math.round(p[k] * s.tezlik / 100)}`;
  const q = s.qolda;
  const asl = { process: p, filament: f, printer: m };
  const yakun = { process: { ...p, ...q.process }, filament: { ...f, ...q.filament[s.plastik] }, printer: { ...m, ...q.printer } };
  return { ...yakun, ikkiQavat: yopishgan && yakun.process.brim_type !== 'no_brim', asl, izoh, ogoh: PLASTIK_OGOH[s.plastik] || '' };
}

// "Hamma sozlamalar" uchun nomlar. Bu yerda yo'q kalitlar "Boshqa" bo'limida o'z nomi bilan chiqadi.
export const BOLIM = [
  ['Qatlam va sifat', 'process', { layer_height: 'Qatlam qalinligi, mm', initial_layer_print_height: 'Birinchi qatlam qalinligi, mm', line_width: 'Chiziq eni, mm', seam_position: 'Chok joyi', ironing_type: 'Ustini dazmollash', elefant_foot_compensation: 'Pastki chet kengayishini tuzatish, mm', xy_hole_compensation: 'Teshik oʻlchamini tuzatish, mm', xy_contour_compensation: 'Tashqi oʻlchamni tuzatish, mm', spiral_mode: 'Vaza rejimi (1/0)', enable_arc_fitting: 'Yoylarni G2/G3 qilish (1/0)' }],
  ['Devor va ichi', 'process', { wall_loops: 'Devorlar soni', wall_generator: 'Devor usuli', wall_sequence: 'Devorlar tartibi', top_shell_layers: 'Ust qatlamlar soni', bottom_shell_layers: 'Past qatlamlar soni', sparse_infill_density: 'Infill foizi', sparse_infill_pattern: 'Infill turi', infill_direction: 'Infill burchagi', infill_wall_overlap: 'Infill devorga kirishi' }],
  ['Tezlik, mm/s', 'process', { outer_wall_speed: 'Tashqi devor', inner_wall_speed: 'Ichki devor', sparse_infill_speed: 'Infill', internal_solid_infill_speed: 'Ichki toʻliq qatlam', top_surface_speed: 'Ustki yuza', initial_layer_speed: 'Birinchi qatlam devori', initial_layer_infill_speed: 'Birinchi qatlam ichi', bridge_speed: 'Koʻprik', travel_speed: 'Boʻsh yurish', default_acceleration: 'Tezlanish, mm/s²', outer_wall_acceleration: 'Tashqi devor tezlanishi' }],
  ['Yopishish', 'process', { brim_type: 'Hoshiya turi', brim_width: 'Hoshiya eni, mm', brim_object_gap: 'Hoshiya va detal orasi, mm', skirt_loops: 'Atrofidagi chiziqlar soni', raft_layers: 'Raft qatlamlari' }],
  ['Koʻp rang', 'process', { flush_multiplier: 'Rang tozalash koeffitsiyenti', flush_into_infill: 'Eski rangni infillga siqish (1/0)', flush_into_support: 'Eski rangni tayanchga siqish (1/0)', prime_volume: 'Minora hajmi, mm³' }],
  ['Tayanch', 'process', { enable_support: 'Tayanch (1/0)', support_type: 'Tayanch turi', support_threshold_angle: 'Qaysi burchakdan boshlab', support_top_z_distance: 'Detal bilan orasi, mm', support_on_build_plate_only: 'Faqat stoldan (1/0)', support_interface_top_layers: 'Oraliq qatlamlar', bridge_no_support: 'Koʻprikka tayanchsiz (1/0)' }],
  ['Plastik', 'filament', { nozzle_temperature: 'Soplo, °C', nozzle_temperature_initial_layer: 'Soplo birinchi qatlamda, °C', textured_plate_temp: 'Stol, °C', textured_plate_temp_initial_layer: 'Stol birinchi qatlamda, °C', filament_flow_ratio: 'Oqim koeffitsiyenti', filament_max_volumetric_speed: 'Eng koʻp oqim, mm³/s', pressure_advance: 'Pressure advance', fan_min_speed: 'Shamol eng kam, %', fan_max_speed: 'Shamol eng koʻp, %', close_fan_the_first_x_layers: 'Shamolsiz qatlamlar soni', full_fan_speed_layer: 'Shamol toʻliq boʻladigan qatlam', slow_down_layer_time: 'Qatlam eng kam vaqti, s', filament_retraction_length: 'Orqaga tortish (nil: printerniki)' }],
  ['Printer', 'printer', { retraction_length: 'Orqaga tortish, mm', retraction_speed: 'Tortish tezligi', z_hop: 'Koʻtarilib yurish, mm', nozzle_diameter: 'Soplo diametri, mm', printable_height: 'Eng baland detal, mm', machine_start_gcode: 'Boshlangʻich kod', machine_end_gcode: 'Tugash kodi', layer_change_gcode: 'Qatlam almashganda kod' }],
];
export const YASHIRIN = new Set(['name', 'type', 'from', 'version', 'filament_settings_id', 'print_settings_id', 'printer_settings_id', 'bed_type']);

// Rang almashganda soplodan qancha eski plastik siqib chiqariladi, mm3. Creality Print'dagi hisob bilan bir xil:
// ochroq rangga o'tishda ko'proq. Koeffitsiyent "Hamma sozlamalar"dan o'zgaradi.
export function tozalashHajmi(ranglar, qolda) {
  const hsv = ([r, g, b]) => { const M = Math.max(r, g, b), d = M - Math.min(r, g, b); const h = !d ? 0 : M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * Math.PI / 3, M ? d / M : 0, M]; };
  const R = ranglar.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)), nur = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const m = [];
  for (const a of R) for (const b of R) {
    if (a === b) { m.push('0'); continue; }
    const [h1, s1, v1] = hsv(a), [h2, s2, v2] = hsv(b), n1 = nur(a), n2 = nur(b);
    let hs = Math.min(1.2, Math.hypot(Math.cos(h1) * s1 * v1 - Math.cos(h2) * s2 * v2, Math.sin(h1) * s1 * v1 - Math.sin(h2) * s2 * v2)), yor;
    if (n2 >= n1) yor = (n2 - n1) ** 0.7 * 560; else { yor = (n1 - n2) * 80; hs = Math.min(0.67 * v2 + 0.33 * v1, hs); }
    hs *= 230;
    m.push(`${Math.round(Math.max(60, Math.sqrt(hs * hs + yor * yor + hs * yor)) + 83)}`);
  }
  return { flush_volumes_matrix: m, flush_multiplier: [`${qolda.flush_multiplier ?? 1}`] };
}
