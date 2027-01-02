import * as THREE from 'three/webgpu';
import { attribute, positionLocal, positionPrevious, normalLocal, vec2, vec3, vec4, float, Fn, sin, cos, texture, uv, transformNormalToView, varying, time, atan, cameraPosition, floor, fract, mix, normalize, smoothstep, positionWorld, dot, max, uniform, PI, deltaTime, step, positionView, screenCoordinate, textureLoad, dFdx, dFdy, fwidth } from 'three/tsl';
import { CONFIG } from '../config.js';
import { loadPacked, loadTexture } from '../core/assets.js';
import { loadAlphaTexture } from '../core/mipmaps.js';
import { buildTree, VARIANTS } from './treeGeometry.js';
import { noise2 } from '../core/random.js';

export const LAYER = { main: 1, proxy: 2 };
// Atlas impostor: 16 arah pandang; dipotret 4x lebih besar lalu dirata-ratakan supaya jarum tidak bergerigi.
const AZ = 16, CELL_W = 128, CELL_H = 256, SS = 4;
const rotY = (v, a) => { const s = sin(a), c = cos(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); };

/** Instance: A = posisi xyz + yaw, B = tinggi, lebar relatif, rona, fase angin. */
function instanced(geometry, material, capacity) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geometry.index;
  for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = 0;
  const m = new THREE.Mesh(g, material); m.frustumCulled = false;
  m.userData.fill = (list) => {
    const n = Math.min(list.length, capacity);
    for (let i = 0; i < n; i++) { A.array.set(list[i].A, i * 4); B.array.set(list[i].B, i * 4); }
    g.instanceCount = n; m.visible = n > 0 && g.index.count > 0; // pohon mati tidak punya daun
    for (const x of [A, B]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * 4); x.needsUpdate = n > 0; }
  };
  return m;
}

export class Forest {
  static async create(renderer, hf, env) {
    const f0 = hf.meta;
    const [twig, buf, bough, barkD, barkN, pineTwig, pineBough] = await Promise.all([loadAlphaTexture('foliage/twig.webp', 0.4), loadPacked('terrain/trees.terrain', f0.trees), loadAlphaTexture('foliage/bough.webp', 0.42), loadTexture('textures/pine_bark_diff.webp'), loadTexture('textures/pine_bark_nor.webp', { srgb: false }), loadAlphaTexture('foliage/pine_twig.webp', 0.4), loadAlphaTexture('foliage/pine_bough.webp', 0.42)]);
    const f = new Forest(); f.hf = hf; f.env = env; f.group = new THREE.Group(); f.wind = uniform(1); f.lodScale = 1;
    f.twig = [twig, pineTwig]; f.leaf = []; f.leafNear = []; [bough, pineBough].forEach((b, i) => f._materials(b, barkD, barkN, i)); f._geometry(); await f._bake(renderer); f._place(buf);
    return f;
  }

  /** Bahan untuk satu jenis pohon: 0 = cemara, 1 = pinus. Kulit kayu dipakai bersama. */
  _materials(bough, barkD, barkN, kind) {
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), env = this.env, wind = this.wind;
    const place = (sway) => Fn(() => {
      const at = (time) => {
      const p = positionLocal.mul(vec3(iB.x.mul(iB.y), iB.x, iB.x.mul(iB.y)));
      const q = rotY(p, iA.w).toVar();
      if (sway) {
        const h = positionLocal.y, r = vec2(p.x, p.z).length();
        const t = time.mul(0.9).add(iB.w.mul(6.28)).add(iA.x.mul(0.05));
        const trunk = sin(t).mul(0.6).add(sin(t.mul(2.3)).mul(0.25)).mul(h.mul(h)).mul(0.13);
        const flutter = sin(time.mul(2.6).add(p.x.mul(3)).add(p.z.mul(2.4)).add(h.mul(31))).mul(r).mul(0.025);
        q.x.addAssign(trunk.mul(wind)); q.z.addAssign(trunk.mul(0.5).mul(wind)); q.y.addAssign(flutter.mul(wind));
      }
      return q.add(iA.xyz);
      };
      // Posisi frame lalu dihitung juga, supaya anti-aliasing temporal tidak mengaburkan daun yang bergoyang.
      positionPrevious.assign(at(time.sub(deltaTime)));
      return at(time);
    })();
    const worldN = varying(rotY(normalLocal, iA.w));
    // Rona tiap pohon: hijau kebiruan, zaitun, atau kekuningan; terang-gelapnya juga berbeda. Kurang dari 1% memerah karena kumbang kulit kayu.
    const tone = mix(mix(vec3(0.5, 0.66, 0.68), vec3(0.6, 0.7, 0.55), smoothstep(0, 0.55, iB.z)), vec3(0.64, 0.71, 0.5), smoothstep(0.55, 1, iB.z)).mul(kind ? vec3(0.82, 1.02, 0.92) : vec3(1));
    const tint = mix(tone.mul(fract(iB.w.mul(7.31)).mul(0.45).add(0.75)), vec3(0.95, 0.62, 0.42), step(0.994, fract(iB.w.mul(13.7)))).toVertexStage();
    const shade = attribute('shade', 'float');
    // Di luar jangkauan peta bayangan, pohon saling menaungi: makin rendah makin gelap, tergantung kerapatan hutan.
    const canopy = (h) => {
      const far = smoothstep(45, 75, iA.xz.sub(cameraPosition.xz).length()), open = smoothstep(0.1, 0.85, h.add(iB.w.sub(0.5).mul(0.5)));
      return mix(float(1), mix(float(0.3), float(1), open), varying(far).mul(env.farLight().b.mul(0.5).add(0.5)));
    };
    const shadeH = varying(attribute('position', 'vec3').y);
    // Cabang yang menempel di wajah pemain disembunyikan supaya tidak menutupi layar.
    const clearOfFace = positionWorld.sub(cameraPosition).length().greaterThan(0.9);
    if (!kind) this.shared = { iA, iB, tint, canopy };

    const leaf = this.leaf[kind] = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 0.82, alphaTest: 0.42 });
    leaf.specularIntensityNode = float(0.12); // jarum pinus nyaris tanpa kilau; tanpa ini pohon memutih saat melawan matahari
    const t = texture(bough, uv());
    leaf.positionNode = place(true);
    leaf.colorNode = vec4(t.rgb.mul(tint).mul(canopy(shadeH)).mul(shade.mul(0.6).add(0.4)).mul(1.5), t.a);
    leaf.normalNode = transformNormalToView(normalize(normalize(worldN).mul(0.8).add(vec3(0, 0.3, 0)).add(env.sunD.mul(0.15))));
    leaf.aoNode = shade.mul(0.5).add(0.5).mul(env.farLight().g);
    // Cahaya tembus daun saat melihat ke arah matahari; ikut gelap di dalam tajuk.
    const back = max(dot(normalize(positionWorld.sub(cameraPosition)), env.sunD), 0).pow(5);
    // `bounce`: cahaya yang memantul antar jarum di dalam tajuk. Tanpa ini sisi yang membelakangi matahari hitam pekat.
    const bounce = vec3(0.16, 0.19, 0.11).mul(env.farLight().g), glow = (rgb) => rgb.mul(vec3(1.0, 1.05, 0.4)).mul(back).mul(shade.pow(3)).mul(env.sunlight()).mul(0.8).add(rgb.mul(tint).mul(bounce));
    leaf.emissiveNode = glow(t.rgb);

    // Pohon dekat: bahan sama, tekstur ranting satuan.
    const near = this.leafNear[kind] = leaf.clone(), tn = texture(this.twig[kind], uv());
    near.maskNode = clearOfFace;
    near.colorNode = vec4(tn.rgb.mul(tint).mul(shade.mul(0.6).add(0.4)).mul(1.35), tn.a);
    near.emissiveNode = glow(tn.rgb);

    // Kedalaman daun dekat digambar lebih dulu dengan bahan kosong, lalu warnanya hanya dihitung untuk daun terdepan.
    const pre = (this.leafDepth ??= [])[kind] = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, colorWrite: false });
    pre.positionNode = near.positionNode; pre.maskNode = clearOfFace; pre.colorNode = vec4(0, 0, 0, tn.a); pre.fog = false;
    near.alphaTest = 0; near.colorNode = vec4(near.colorNode.rgb, 1); near.maskNode = null; near.depthFunc = THREE.EqualDepth; near.depthWrite = false;

    if (this.bark) return;
    const bark = this.bark = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.95 });
    bark.specularIntensityNode = float(0.2); // Hanya dahan yang boleh disembunyikan; batang utama (dekat sumbu pohon) selalu utuh.
    const fromAxis = varying(attribute('position', 'vec3').xz.length());
    bark.maskNode = clearOfFace.or(fromAxis.lessThan(0.05));
    bark.positionNode = place(true);
    const bt = texture(barkD, uv().mul(vec2(1, 1))).rgb;
    bark.colorNode = mix(vec3(dot(bt, vec3(0.333))), bt, 0.45).mul(mix(vec3(1.15, 1.05, 0.95), vec3(1.7, 1.15, 0.72), smoothstep(0.015, 0.03, fromAxis))).mul(shade.mul(0.35).add(0.65));
    const bn = texture(barkN, uv()).xy.mul(2).sub(1);
    bark.normalNode = transformNormalToView(normalize(worldN.add(vec3(worldN.z, 0, worldN.x.negate()).mul(bn.x)).add(vec3(0, bn.y.mul(0.8), 0))));
    bark.aoNode = shade.mul(0.55).add(0.45).mul(env.farLight().g);
    this.barkMap = barkD;
  }

  _geometry() {
    this.lods = [
      VARIANTS.map((v) => buildTree({ ...v, segs: 3, twigs: 11, trunkSides: 16 })),
      VARIANTS.map((v) => buildTree({ ...v, boughs: Math.round(v.boughs * 0.62), width: v.width * 1.5, segs: 1, trunkSides: 4 })),
    ];
    // Geometri sedang dipakai dua kali: dengan bayangan (dekat) dan tanpa bayangan.
    this.lods.push(this.lods[1], this.lods[1]);
    // Indeks 4 = `clear`: bentuk sama dengan pohon dekat, rantingnya lebih sedikit tetapi lebih besar.
    this.lods.push(VARIANTS.map((v) => buildTree({ ...v, segs: 1, twigs: 5, twigSize: 1.45, trunkSides: 8 })));
    const caps = [300, 1600, 5000, 600, 400], detailed = (i) => i === 0 || i === 4;
    // Indeks 3 = wakil sederhana pohon dekat, hanya untuk bayangan dan pantulan.
    this.meshes = this.lods.map((l, i) => l.map((g, v) => {
      const kind = VARIANTS[v].pine ? 1 : 0;
      const a = instanced(g.leaves, (detailed(i) ? this.leafNear : this.leaf)[kind], caps[i]), b = instanced(g.trunk, this.bark, caps[i]);
      // Batang dan daun memakai daftar instance yang sama.
      b.geometry.setAttribute('iA', a.geometry.attributes.iA); b.geometry.setAttribute('iB', a.geometry.attributes.iB);
      for (const m of [a, b]) { m.castShadow = i === 1 || i === 3; if (i === 3) m.layers.set(LAYER.proxy); m.receiveShadow = i < 2 || i === 4; if (detailed(i)) m.layers.set(LAYER.main); this.group.add(m); }
      const fill = a.userData.fill; let pre = null;
      if (detailed(i)) { pre = new THREE.Mesh(a.geometry, this.leafDepth[kind]); pre.frustumCulled = false; pre.layers.set(LAYER.main); this.group.add(pre); }
      const sync = () => { if (pre) pre.visible = a.visible; };
      return { order: (n) => { a.renderOrder = b.renderOrder = n; if (pre) { pre.renderOrder = n - 1; a.renderOrder = n + 0.5; } }, show: (v) => { b.visible = v && a.geometry.instanceCount > 0; a.visible = b.visible && a.geometry.index.count > 0; sync(); }, fill: (list) => { fill(list); b.geometry.instanceCount = a.geometry.instanceCount; b.visible = a.geometry.instanceCount > 0; sync(); } };
    }));
  }

  /**
   * Potret tiap perawakan dari 16 arah menjadi atlas untuk pohon jauh.
   * Tahap 1 memotret 4x lebih besar (warna, arah permukaan, kedalaman). Tahap 2 mengecilkannya sambil menghitung
   * bayangan di dalam tajuk dari kedalaman: piksel yang tertutup cabang di atas atau di depannya digelapkan.
   */
  async _bake(renderer) {
    const W = AZ * CELL_W, H = VARIANTS.length * CELL_H, nearest = { type: THREE.HalfFloatType, colorSpace: THREE.NoColorSpace, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const bigC = new THREE.RenderTarget(W * SS, CELL_H * SS, nearest), bigN = new THREE.RenderTarget(W * SS, CELL_H * SS, nearest);
    const mk = () => new THREE.RenderTarget(W, H, { type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 2, depthBuffer: false });
    const rtC = mk(), rtN = mk();
    const shade = attribute('shade', 'float'), depth = positionView.z.add(1).div(0.6).add(0.5);
    const basic = (color, leafy) => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: leafy ? 0.42 : 0 }); m.colorNode = color; return m; };
    const leafC = this.twig.map((t) => { const s = texture(t, uv()); return basic(vec4(s.rgb.mul(shade.mul(0.45).add(0.55)).mul(1.5), s.a), true); });
    // Kedalaman disimpan di kanal alpha, jadi lubang daun dibuang dengan discard, bukan dengan alpha.
    const leafN = this.twig.map((t) => basic(Fn(() => { texture(t, uv()).a.lessThan(0.42).discard(); return vec4(normalLocal.mul(0.5).add(0.5), depth); })(), false));
    const woodC = basic(vec4(texture(this.barkMap, uv()).rgb.mul(shade), 1)), woodN = basic(vec4(normalLocal.mul(0.5).add(0.5), depth));
    for (const m of [...leafN, woodN]) m.blending = THREE.NoBlending;
    const cam = new THREE.OrthographicCamera(-0.25, 0.25, 1.0, 0, -2, 2);
    const clear = new THREE.Color(); renderer.getClearColor(clear); const ca = renderer.getClearAlpha(), ac = renderer.autoClear;
    renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
    for (const rt of [rtC, rtN]) { renderer.setRenderTarget(rt); renderer.clear(); }

    const row = uniform(0), at = (x, y) => screenCoordinate.xy.sub(vec2(0, row.mul(CELL_H))).floor().mul(SS).add(vec2(x, y)).toIVec2();
    const shrink = (wantNormal) => Fn(() => {
      const sum = vec4(0).toVar(), cov = float(0).toVar(), d = float(0).toVar();
      for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) {
        const c = textureLoad(bigC.texture, at(x, y)), n = textureLoad(bigN.texture, at(x, y)), a = step(0.3, c.a);
        sum.addAssign(vec4(wantNormal ? n.xyz : c.rgb, 1).mul(a)); cov.addAssign(a); d.addAssign(n.a.mul(a));
      }
      d.divAssign(cov.max(1));
      // Halangan: contoh ke atas dan ke samping, makin jauh makin lemah. Arah bawah tidak dihitung karena cahaya datang dari atas.
      const occ = float(0).toVar(); let total = 0;
      for (const [dx, dy, w] of [[0, -5, 1], [-3, -5, 0.8], [3, -5, 0.8], [0, -12, 1], [-7, -10, 0.8], [7, -10, 0.8], [0, -24, 0.7], [-12, -20, 0.6], [12, -20, 0.6], [-9, 0, 0.5], [9, 0, 0.5], [0, -40, 0.5]]) {
        const q = at(dx + SS / 2, dy + SS / 2), hit = step(0.3, textureLoad(bigC.texture, q).a), front = textureLoad(bigN.texture, q).a.sub(d).mul(0.6);
        occ.addAssign(hit.mul(smoothstep(0.002, 0.02, front)).mul(smoothstep(0.16, 0.07, front)).mul(w)); total += w;
      }
      const open = occ.div(total).mul(1.25).clamp(0, 1).oneMinus(), k = cov.div(SS * SS), mean = sum.xyz.div(cov.max(1));
      return wantNormal ? vec4(mean.mul(k), open.mul(k)) : vec4(mean.mul(open.mul(0.62).add(0.38)).max(0).sqrt().mul(k), k);
    })();
    const passes = [[rtC, false], [rtN, true]].map(([rt, n]) => { const m = new THREE.NodeMaterial(); m.fragmentNode = shrink(n); m.blending = THREE.NoBlending; m.depthTest = m.depthWrite = false; return [rt, new THREE.QuadMesh(m)]; });
    for (let v = 0; v < VARIANTS.length; v++) {
      const g = this.lods[0][v], kind = VARIANTS[v].pine ? 1 : 0;
      for (const [rt, ml, mb] of [[bigC, leafC[kind], woodC], [bigN, leafN[kind], woodN]]) {
        const scene = new THREE.Scene(); scene.add(new THREE.Mesh(g.trunk, mb)); if (g.leaves.index.count) scene.add(new THREE.Mesh(g.leaves, ml));
        renderer.setRenderTarget(rt); rt.scissorTest = false; renderer.clear();
        for (let k = 0; k < AZ; k++) {
          const th = (k / AZ) * Math.PI * 2; cam.position.set(Math.sin(th), 0, Math.cos(th)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
          rt.viewport.set(k * CELL_W * SS, 0, CELL_W * SS, CELL_H * SS); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.render(scene, cam);
        }
      }
      row.value = v;
      for (const [rt, quad] of passes) { rt.viewport.set(0, v * CELL_H, W, CELL_H); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); quad.render(renderer); }
    }
    for (const rt of [rtC, rtN]) { rt.scissorTest = false; rt.viewport.set(0, 0, W, H); }
    renderer.setRenderTarget(null); renderer.setClearColor(clear, ca); renderer.autoClear = ac;
    await renderer.backend.device.queue.onSubmittedWorkDone(); bigC.dispose(); bigN.dispose();
    this.atlas = { color: rtC, normal: rtN };
    this._impostorMaterial(rtC.texture, rtN.texture);
  }

  _impostorMaterial(colorT, normalT) {
    const { iA, iB, tint, canopy } = this.shared, env = this.env;
    const variant = attribute('iV', 'float');
    const m = this.impostor = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.85, alphaTest: 0.45, side: THREE.DoubleSide });
    m.specularIntensityNode = float(0.06);
    const toCam = cameraPosition.xz.sub(iA.xz), ang = atan(toCam.x, toCam.y);
    m.positionNode = Fn(() => {
      const d = toCam.div(toCam.length()), lx = positionLocal.x.mul(iB.x).mul(iB.y), y = positionLocal.y.mul(iB.x);
      const o = vec3(iA.x.add(d.y.mul(lx)), iA.y.add(y), iA.z.sub(d.x.mul(lx))).toVar();
      positionPrevious.assign(o);
      return o;
    })();
    // Campur dua arah potret terdekat supaya pohon tidak berganti bentuk mendadak saat pemain berjalan.
    const rel = fract(ang.sub(iA.w).div(PI.mul(2)).add(2)).mul(AZ);
    const cell = varying(floor(rel), 'impCell').add(0.5).floor(), blend = smoothstep(0.42, 0.58, varying(fract(rel), 'impBlend')), V = varying(variant, 'impVar').add(0.5).floor();
    // Render target WebGPU: baris v berada di atas.
    const auv = (c) => vec2(c.add(uv().x).div(AZ), V.add(uv().y.oneMinus()).div(VARIANTS.length));
    const u0 = auv(cell), u1 = auv(cell.add(1).mod(AZ)), g = vec2(uv().x.div(AZ), uv().y.oneMinus().div(VARIANTS.length)), gx = dFdx(g), gy = dFdy(g);
    const c = mix(texture(colorT, u0).grad(gx, gy), texture(colorT, u1).grad(gx, gy), blend), n = mix(texture(normalT, u0).grad(gx, gy), texture(normalT, u1).grad(gx, gy), blend);
    // Warna dan normal tersimpan dikali cakupan; bagi dulu, baru dibaca. Urutan terbalik membuat normal mipmap condong ke satu arah.
    const a = c.a.max(0.004), col = c.rgb.div(a), nm = n.xyz.div(a).mul(2).sub(1), open = n.a.div(a).clamp(0, 1);
    // Makin kecil di layar, makin dikuatkan cakupannya supaya tajuk tidak menipis.
    const lod = fwidth(uv().y).mul(CELL_H).max(1).log2();
    m.colorNode = vec4(col.mul(col).mul(tint).mul(canopy(uv().y)), c.a.mul(lod.mul(0.07).add(1)));
    const yaw = varying(iA.w, 'impYaw');
    m.normalNode = transformNormalToView(normalize(normalize(rotY(nm, yaw)).mul(0.85).add(vec3(0, 0.3, 0)).add(env.sunD.mul(0.15))));
    m.aoNode = env.farLight().g.mul(open.mul(0.7).add(0.3));
  }

  _place(d) {
    const near = [], far = [], hf = this.hf, fr = (x) => x - Math.floor(x);
    // Pinus tumbuh berkelompok: porsinya naik-turun mengikuti noise, bukan tersebar rata.
    const pick = (u, stand) => {
      const w = VARIANTS.map((v) => v.share * (v.pine ? Math.max(0.1, 1 + stand * 5) : 1)); let t = u * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < w.length; i++) if ((t -= w[i]) <= 0) return i; return 0;
    }, young = VARIANTS.flatMap((v, i) => (v.young ? [i] : []));
    const count = d.length / 3;
    for (let n = 0; n < count; n++) {
      const i = n * 4, x = d[n] / 6 - 5400, z = d[n + count] / 6 - 5400, h = d[n + count * 2] / 1000, r1 = fr(Math.sin(i * 12.9898) * 43758.5), r2 = fr(Math.sin(i * 78.233) * 12543.1), r3 = fr(Math.sin(i * 3.17) * 9631.7);
      // Di lereng, pangkal ditanam lebih dalam supaya sisi bawahnya tidak menggantung.
      const y = hf.height(x, z) - 0.05 - Math.min(0.6, hf.slope(x, z) * h * 0.022);
      const tint = Math.min(1, Math.max(0, 0.42 + noise2(x / 60, z / 60) * 0.7 + (r3 - 0.5) * 0.6));
      const o = { A: [x, y, z, r1 * 6.283], B: [h, 0.85 + r2 * 0.4, tint, r3], v: pick(fr(r2 * 57.3 + r3), noise2(x / 45 + 7, z / 45)), x, z };
      (Math.hypot(x, z) < 400 ? near : far).push(o);
    }
    // Pohon muda di sekeliling danau: mengisi celah di bawah tajuk dan di tepi air.
    for (let i = 0; i < 26000; i++) {
      const a = fr(Math.sin(i * 91.7) * 4375.5) * 6.283, q = 60 + Math.pow(fr(Math.sin(i * 17.3) * 9341.3), 1.5) * 190, x = -21 + Math.cos(a) * q, z = -19 + Math.sin(a) * q, y = hf.height(x, z);
      if (y < 0.35 || noise2(x / 11, z / 11) < -0.12 || hf.slope(x, z) > 0.8) continue;
      const r1 = fr(Math.sin(i * 7.7) * 3331.1), r2 = fr(Math.sin(i * 5.1) * 7771.9);
      near.push({ A: [x, y - 0.08, z, r1 * 6.283], B: [0.7 + r2 * r2 * 4.2, 1.25 + r1 * 0.7, Math.min(1, 0.5 + r2 * 0.5), r1], v: young[(fr(r1 * 31.7) * young.length) | 0], x, z });
    }
    this.near = near; this.count = near.length + far.length;
    const quad = new THREE.PlaneGeometry(0.5, 1); quad.translate(0, 0.5, 0);
    const mk = (list, cap) => {
      const m = instanced(quad, this.impostor, cap), V = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      m.geometry.setAttribute('iV', V);
      const fill = m.userData.fill;
      m.userData.fill = (l) => { l.forEach((o, i) => { if (i < cap) V.array[i] = o.v; }); V.needsUpdate = true; fill(l); };
      m.userData.fill(list); this.group.add(m); return m;
    };
    this.nearImp = mk([], near.length);
    const sect = new Map();
    for (const o of far) { const k = ((Math.atan2(o.z, o.x) / Math.PI + 1) * 12 | 0) * 4 + (Math.hypot(o.x, o.z) > 1100 ? Math.hypot(o.x, o.z) > 2300 ? 2 : 1 : 0); (sect.get(k) ?? sect.set(k, []).get(k)).push(o); }
    for (const l of sect.values()) {
      const m = mk(l, l.length), b = new THREE.Box3(); l.forEach((o) => b.expandByPoint(new THREE.Vector3(o.A[0], o.A[1] + 8, o.A[2])));
      m.geometry.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); m.geometry.boundingSphere.radius += 15; m.frustumCulled = true;
    }
  }

  setLodScale(s, p) { this.lodScale = s; if (p) this.update(p, true); }

  update(p, force) {
    if (!force && this.last && Math.hypot(p.x - this.last.x, p.z - this.last.z) < CONFIG.lod.moveStep) return;
    this.last = { x: p.x, z: p.z };
    const b = [0, 1, 2, 3].map(() => VARIANTS.map(() => [])), imp = [], R = CONFIG.lod, sc = this.lodScale;
    const rFull = R.full * sc, rClear = R.clear * sc, rShadow = R.shadow * sc, rMid = R.mid * sc;
    for (const o of this.near) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      const k = o.B[0] < 5 ? 1.9 : 1; // pohon kecil turun LOD lebih cepat
      if (d * k < rFull) b[0][o.v].push(o); else if (d * k < rClear) b[3][o.v].push(o); else if (d * k < rShadow) b[1][o.v].push(o); else if (d * k < rMid) b[2][o.v].push(o); else imp.push(o);
    }
    // Urut dari dekat ke jauh: piksel tertutup dibuang lebih awal.
    for (const l of b) for (const q of l) { for (const o of q) o.d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; q.sort((m, n) => m.d - n.d); }
    const clear = b.pop(); b.push(b[0].map((l, v) => l.concat(clear[v])), clear);
    this.meshes.forEach((l, i) => l.forEach((m, v) => m.fill(b[i][v])));
    this.nearImp.userData.fill(imp);
    this.stats = { full: b[0].flat().length, clear: clear.flat().length, mid: b[1].flat().length + b[2].flat().length, impostorNear: imp.length, total: this.count };
  }

  /** Singkirkan pohon di area yang harus lapang (titik pandang awal). */
  clear(test) { this.near = this.near.filter((o) => !test(o.x, o.z, o)); }
}
