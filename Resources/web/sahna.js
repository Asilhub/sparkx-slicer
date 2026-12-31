// 3D sahna: studiya yorug'ligi, stol, plastik model va qatlamlar.
import * as THREE from 'three';
import { OrbitControls } from '/web/vendor/three/OrbitControls.js';
import { TURLAR } from '/web/gcode.js';

const MM = 260;
export function sahnaYasa(canvas) {
  const render = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  render.setPixelRatio(Math.min(devicePixelRatio, 2));
  render.shadowMap.enabled = true; render.shadowMap.type = THREE.PCFSoftShadowMap; render.shadowMap.autoUpdate = false;
  render.localClippingEnabled = true;
  render.toneMapping = THREE.ACESFilmicToneMapping; render.toneMappingExposure = 1.15;
  const sahna = new THREE.Scene();
  const kam = new THREE.PerspectiveCamera(30, 1, 5, 4000); kam.up.set(0, 0, 1);
  const boshqar = new OrbitControls(kam, canvas); boshqar.maxDistance = 1800;

  // Aks etadigan muhit: qorong'i xona va uchta yumshoq chiroq
  const xona = new THREE.Scene(); xona.background = new THREE.Color(0x5a5d61);
  const lampa = (x, y, z, w, h, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); xona.add(m); };
  lampa(0, 0, 10, 9, 9, 3.2); lampa(-10, -5, 5, 5, 8, 4); lampa(9, 6, 4, 4, 7, 1.6);
  const pol = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x1d1e20 })); pol.position.z = -6; xona.add(pol);
  const pm = new THREE.PMREMGenerator(render); sahna.environment = pm.fromScene(xona, 0.03).texture; pm.dispose();

  const quyosh = new THREE.DirectionalLight(0xfff6ea, 1.55);
  quyosh.position.set(130 - 190, 130 - 150, 330); quyosh.target.position.set(130, 130, 0);
  quyosh.castShadow = true; quyosh.shadow.mapSize.set(4096, 4096); quyosh.shadow.radius = 5; quyosh.shadow.bias = -0.0006; quyosh.shadow.normalBias = 0.25;
  Object.assign(quyosh.shadow.camera, { left: -230, right: 230, top: 230, bottom: -230, near: 10, far: 900 });
  sahna.add(quyosh, quyosh.target);

  let kadr = 0;
  const chiz = () => { if (!kadr) kadr = requestAnimationFrame(() => { kadr = 0; render.render(sahna, kam); }); };
  const soya = () => { render.shadowMap.needsUpdate = true; chiz(); };
  boshqar.addEventListener('change', chiz);

  // ---- Stol: g'adir-budur PEI qoplamali po'lat plastina
  const naqsh = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), im = x.createImageData(512, 512);
    let r = 7; for (let i = 0; i < im.data.length; i += 4) { r = (r * 16807) % 2147483647; const v = 90 + (r % 130); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.012, 0.012); t.anisotropy = 8; return t;
  })();
  const shakl = new THREE.Shape(), R = 6;
  shakl.moveTo(R, 0); shakl.lineTo(MM - R, 0); shakl.quadraticCurveTo(MM, 0, MM, R); shakl.lineTo(MM, MM - R); shakl.quadraticCurveTo(MM, MM, MM - R, MM);
  shakl.lineTo(R, MM); shakl.quadraticCurveTo(0, MM, 0, MM - R); shakl.lineTo(0, R); shakl.quadraticCurveTo(0, 0, R, 0);
  const pei = new THREE.MeshStandardMaterial({ color: 0x1f2022, roughness: 0.7, metalness: 0.2, bumpMap: naqsh, bumpScale: 1.4 });
  const stol = new THREE.Mesh(new THREE.ExtrudeGeometry(shakl, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.4, bevelSegments: 2 }), pei);
  stol.position.z = -1.95; stol.receiveShadow = true; sahna.add(stol);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(MM - 4, MM - 4, 9), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.6, metalness: 0.4 }));
  tag.position.set(130, 130, -7.2); sahna.add(tag);
  const chiziq = [];
  for (let i = 20; i < MM; i += 20) chiziq.push(i, 4, 0, i, MM - 4, 0, 4, i, 0, MM - 4, i, 0);
  const tor = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(chiziq, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07 }));
  tor.position.z = 0.02; sahna.add(tor);

  // ---- Model
  const plastik = new THREE.MeshPhysicalMaterial({ color: 0xcfd2d6, roughness: 0.46, clearcoat: 0.18, clearcoatRoughness: 0.5, side: THREE.DoubleSide });
  const modelM = new THREE.Mesh(new THREE.BufferGeometry(), plastik); modelM.castShadow = modelM.receiveShadow = true; modelM.visible = false; sahna.add(modelM);
  // Kesilgan qatlam ustidagi qolgan qismi: yengil soya bo'lib ko'rinadi
  const ustTek = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), kesimTek = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1000);
  const arvoh = new THREE.Mesh(modelM.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: [ustTek] }));
  arvoh.visible = false; arvoh.renderOrder = 2; sahna.add(arvoh);

  // ---- Qatlamlar: har kesma bitta nusxa, yon tomoni yumaloq ipga o'xshab yoritiladi
  const uni = { kopR: { value: 0 }, uyaR: { value: [0, 1, 2, 3].map(() => new THREE.Color(0xcfd2d6)) }, rang: { value: TURLAR.map(() => new THREE.Color()) }, yoq: { value: TURLAR.map(() => 1) } };
  const bosh = `#include <common>
    attribute vec4 yol; attribute vec4 shakl; uniform vec3 rang[${TURLAR.length}]; uniform float yoq[${TURLAR.length}]; uniform float kopR; uniform vec3 uyaR[4]; varying vec3 vIp;
    int turi() { return int(mod(shakl.w + 0.5, 16.0)); }
    vec3 ipJoy() { vec2 d = yol.zw - yol.xy; float l = max(length(d), 1e-4); d /= l; vec2 n = vec2(-d.y, d.x);
      vec2 p = mix(yol.xy, yol.zw, position.x) + d * (position.x - 0.5) * shakl.y * 0.6 + n * position.y * shakl.y;
      return vec3(p, shakl.x + (position.z - 1.0) * shakl.z) * yoq[turi()]; }`;
  const ulan = (m, rangli) => { m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', bosh).replace('#include <begin_vertex>', 'vec3 transformed = ipJoy();');
    if (!rangli) return;
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `vec2 yd = yol.zw - yol.xy; yd /= max(length(yd), 1e-4); bool ust = abs(normal.z) > 0.5;
      vec3 objectNormal = normalize(vec3(vec2(-yd.y, yd.x) * position.y * 2.0 * (ust ? 0.75 : 1.0) + yd * normal.x, (position.z * 2.0 - 1.0) * (ust ? 1.0 : 0.75)));
      vIp = kopR > 0.5 ? uyaR[int((shakl.w + 0.5) / 16.0)] : rang[turi()];`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIp;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vIp;');
  }; return m; };
  const ip = ulan(new THREE.MeshStandardMaterial({ roughness: 0.48, clippingPlanes: [kesimTek], clipShadows: true }), true);
  const ipSoya = ulan(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, clippingPlanes: [kesimTek], clipShadows: true }), false);
  let yolM = null;
  // Model: har uchburchak o'z uyasi rangida, belgilangan balandlikdan yuqorisi boshqa rangda
  const baland = { bz: { value: new Float32Array(8).fill(1e6) }, bu: { value: new Float32Array(8) }, uyaR: uni.uyaR };
  plastik.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, baland);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tri; varying float vTri; varying float vZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTri = tri; vZ = position.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTri; varying float vZ; uniform float bz[8]; uniform float bu[8]; uniform vec3 uyaR[4];')
      .replace('#include <color_fragment>', '#include <color_fragment>\nint u = int(vTri + 0.5); bool sinov = u > 7; if (sinov) u -= 8; for (int i = 0; i < 8; i++) if (vZ > bz[i]) u = int(bu[i] + 0.5); diffuseColor.rgb = sinov ? mix(uyaR[u], vec3(1.0), 0.35) : uyaR[u];');
  };

  // Detal o'lchamlari: uchta chiziq, yonida nomi va mm
  const olchovG = new THREE.Group(); olchovG.visible = false; sahna.add(olchovG);
  function yozuv(matn, rang, joy) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), sh = '600 44px -apple-system'; x.font = sh;
    c.width = Math.ceil(x.measureText(matn).width) + 36; c.height = 68;
    x.fillStyle = rang; x.beginPath(); x.roundRect(0, 0, c.width, 68, 18); x.fill(); x.font = sh; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(matn, 18, 35);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, toneMapped: false })); m.scale.set(0.021 * c.width / 68, 0.021, 1); m.position.set(...joy); m.renderOrder = 6; return m;
  }

  const api = {
    kam, boshqar, chiz, soya, modelM, arvoh,
    hajm(w, h) { render.setSize(w, h, false); kam.aspect = w / h; kam.updateProjectionMatrix(); chiz(); },
    fon(qorongi) {
      const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
      for (const [k, r] of qorongi ? [[0, '#3b3e42'], [0.55, '#2a2c2f'], [1, '#1b1c1e']] : [[0, '#f1f2f3'], [0.6, '#dcdee1'], [1, '#c3c6ca']]) g.addColorStop(k, r);
      x.fillStyle = g; x.fillRect(0, 0, 4, 256);
      sahna.background?.dispose?.(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; sahna.background = t;
      arvoh.material.color.set(qorongi ? 0xffffff : 0x20242a); arvoh.material.opacity = qorongi ? 0.055 : 0.07;
      chiz();
    },
    model(p) {
      modelM.geometry.dispose();
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(silliq(p), 3));
      g.setAttribute('tri', new THREE.BufferAttribute(new Uint8Array(p.length / 3), 1));
      modelM.geometry = arvoh.geometry = g; soya();
    },
    ranglar(hexlar) { // 4 ta uya rangi; juda qora yoki oq plastikda shakl ko'rinmay qolmasin
      hexlar.forEach((hex, i) => { const c = uni.uyaR.value[i].set(hex), h = {}; c.getHSL(h); if (h.l < 0.09) c.setHSL(h.h, h.s, 0.09); if (h.l > 0.86) c.setHSL(h.h, h.s, 0.86); }); chiz();
    },
    triRang(f) { const a = modelM.geometry.getAttribute('tri'); for (let i = 0; i < a.count; i++) a.array[i] = f(Math.floor(i / 3)); a.needsUpdate = true; chiz(); },
    balandRang(l) { for (let i = 0; i < 8; i++) { baland.bz.value[i] = l[i]?.z ?? 1e6; baland.bu.value[i] = l[i]?.uya ?? 0; } chiz(); },
    // ichi=false: har uya o'z rangida; ichi=true: har tur o'z rangida, infill ajralib turadi
    ipRang(ichi) { TURLAR.forEach((t, i) => uni.rang.value[i].set(t[1])); uni.kopR.value = ichi ? 0 : 1; chiz(); },
    // Printer ekrani uchun detalning kichik rasmi (stolsiz, foni shaffof)
    surat(oq) {
      const fon = sahna.background, kor = [stol, tag, tor, arvoh, modelM, yolM, olchovG].map((o) => [o, o?.visible]), n = Math.max(...oq);
      const W = render.domElement.width, H = render.domElement.height, pr = render.getPixelRatio();
      const k = new THREE.PerspectiveCamera(30, 1, 5, 4000); k.up.set(0, 0, 1);
      const b = new THREE.Box3().setFromBufferAttribute(modelM.geometry.getAttribute('position')).getBoundingSphere(new THREE.Sphere());
      k.position.copy(b.center).add(new THREE.Vector3(-0.5, -0.95, 0.72).normalize().multiplyScalar(b.radius / Math.sin(Math.PI / 12))); k.lookAt(b.center);
      kor.forEach(([o]) => { if (o) o.visible = o === modelM; }); sahna.background = null;
      render.setPixelRatio(1); render.setSize(n, n, false); render.shadowMap.needsUpdate = true; render.setClearColor(0, 0); render.render(sahna, k);
      const r = oq.map((o) => { const c = document.createElement('canvas'); c.width = c.height = o; c.getContext('2d').drawImage(render.domElement, 0, 0, o, o); return c.toDataURL('image/png').split(',')[1]; });
      kor.forEach(([o, v]) => { if (o) o.visible = v; }); sahna.background = fon;
      render.setPixelRatio(pr); render.setSize(W / pr, H / pr, false); soya();
      return r;
    },
    olchamlar(ch, nomlar) { // ch null bo'lsa yashiradi
      olchovG.children.forEach((o) => { o.material.map?.dispose(); o.material.dispose(); if (o.isLine) o.geometry.dispose(); }); olchovG.clear(); olchovG.visible = !!ch;
      if (ch) { const [a, b] = [ch.min, ch.max], g = 5, z = 0.3;
        [[[a[0], a[1] - g, z], [b[0], a[1] - g, z], '#c2483d'], [[a[0] - g, a[1], z], [a[0] - g, b[1], z], '#2f8a55'], [[b[0] + g, a[1] - g, 0], [b[0] + g, a[1] - g, b[2]], '#2f6fd0']].forEach(([p, q, r], i) => {
          const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p), new THREE.Vector3(...q)]), new THREE.LineBasicMaterial({ color: r, depthTest: false, toneMapped: false })); l.renderOrder = 5;
          olchovG.add(l, yozuv(nomlar[i], r, p.map((v, k) => (v + q[k]) / 2)));
        }); }
      chiz();
    },
    ipYoq(i, y) { uni.yoq.value[i] = y ? 1 : 0; soya(); },
    yol(seg) {
      if (yolM) { sahna.remove(yolM); yolM.geometry.dispose(); }
      const b = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0.5), geo = new THREE.InstancedBufferGeometry();
      geo.index = b.index; geo.setAttribute('position', b.attributes.position); geo.setAttribute('normal', b.attributes.normal);
      const buf = new THREE.InstancedInterleavedBuffer(seg, 8);
      geo.setAttribute('yol', new THREE.InterleavedBufferAttribute(buf, 4, 0)); geo.setAttribute('shakl', new THREE.InterleavedBufferAttribute(buf, 4, 4));
      yolM = new THREE.Mesh(geo, ip); yolM.customDepthMaterial = ipSoya; yolM.frustumCulled = false;
      yolM.castShadow = seg.length / 8 < 1.2e6; yolM.receiveShadow = true; sahna.add(yolM);
    },
    yolKor(y) { if (yolM) yolM.visible = y; },
    yolSon(n, z, kesim) { // n ta kesma, z balandlikkacha; kesim: old tomondan qancha mm olib tashlanadi
      yolM.geometry.instanceCount = n; ustTek.constant = -z - 0.01; kesimTek.constant = -kesim; soya();
    },
  };
  return api;
}

// Silliq yuzalar silliq, 30° dan o'tkir qirralar o'tkir ko'rinadi
function silliq(p) {
  const n = p.length / 3, N = new Float32Array(p.length), yuz = new Float32Array(p.length / 3), bosh = new Map(), keyin = new Int32Array(n).fill(-1);
  for (let i = 0, t = 0; i < p.length; i += 9, t += 3) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    yuz[t] = ay * bz - az * by; yuz[t + 1] = az * bx - ax * bz; yuz[t + 2] = ax * by - ay * bx;
  }
  const uz = (t) => Math.hypot(yuz[t], yuz[t + 1], yuz[t + 2]) || 1;
  for (let v = 0; v < n; v++) {
    const k = (Math.round(p[v * 3] * 500) * 4194304 + Math.round(p[v * 3 + 1] * 500)) * 131072 + Math.round(p[v * 3 + 2] * 500);
    const b = bosh.get(k); if (b !== undefined) keyin[v] = b; bosh.set(k, v);
  }
  for (const b of bosh.values()) for (let v = b; v >= 0; v = keyin[v]) {
    const t = Math.floor(v / 3) * 3, l = uz(t); let x = 0, y = 0, z = 0, q = 0;
    for (let w = b; w >= 0 && q < 200; w = keyin[w], q++) {
      const u = Math.floor(w / 3) * 3;
      if ((yuz[t] * yuz[u] + yuz[t + 1] * yuz[u + 1] + yuz[t + 2] * yuz[u + 2]) / (l * uz(u)) > 0.866) { x += yuz[u]; y += yuz[u + 1]; z += yuz[u + 2]; }
    }
    const L = Math.hypot(x, y, z) || 1; N[v * 3] = x / L; N[v * 3 + 1] = y / L; N[v * 3 + 2] = z / L;
  }
  return N;
}
