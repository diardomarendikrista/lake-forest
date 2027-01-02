import * as THREE from 'three/webgpu';
import { CONFIG, QUALITY } from './config.js';
import { loading } from './core/loadingScreen.js';
import { preloadAll, releaseAssets } from './core/preload.js';
import { compileInBackground, uploadTextures } from './core/warmup.js';
import { loadHDR, loadJSON, loadTexture } from './core/assets.js';
import { PlanarReflection } from './core/reflection.js';
import { createPost } from './core/post.js';
import { createEnvironment } from './materials/environment.js';
import { cloudSky } from './materials/clouds.js';
import { Heightfield } from './world/heightfield.js';
import { createTerrain } from './world/terrain.js';
import { createWater } from './world/water.js';
import { createShore, SEATS } from './world/shore.js';
import { LAKE, Trail } from './world/trail.js';
import { scanFloating } from './world/seat.js';
import { Forest, LAYER } from './world/forest.js';
import { Player } from './player/controls.js';
import { TouchControls } from './player/touch.js';
import { isTouchDevice, loadQuality, saveQuality, LowFpsGuard } from './core/quality.js';
import { Ambience } from './audio/ambience.js';
import { AdaptiveResolution } from './core/resolution.js';
import { EyeAdaptation } from './core/eyeAdaptation.js';
import { StatsPanel } from './core/stats.js';
import { bindVolumeKeys } from './audio/volume.js';

const qa = new URLSearchParams(location.search), say = (t) => loading.fail(t);
const touch = isTouchDevice();
if (touch) document.body.classList.add('touch');
// Galat apa pun saat memuat ditampilkan di layar, bukan hanya di konsol.
let booted = false;
addEventListener('unhandledrejection', (e) => { if (!booted) loading.fail(e.reason?.message ?? 'Could not load.'); });
addEventListener('error', (e) => { if (!booted) loading.fail(e.error?.message ?? e.message); });
if (!navigator.gpu) { say('This browser does not support WebGPU. Use a recent Chrome or Edge.'); throw new Error('no webgpu'); }

const renderer = new THREE.WebGPURenderer({ antialias: false, reversedDepthBuffer: true });
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = CONFIG.exposure;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
await renderer.init();
if (!renderer.backend.isWebGPUBackend) { say('WebGPU is not available on this device.'); throw new Error('webgl fallback'); }
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(CONFIG.fov, 1, 0.12, 16000);
camera.coordinateSystem = THREE.WebGPUCoordinateSystem; camera._reversedDepth = true;
const resolution = new AdaptiveResolution((s) => renderer.setPixelRatio(s));
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); resolution.reset(); if (paused) frame(); };
let paused = false; addEventListener('resize', resize); resize();

await preloadAll((d, t) => loading.download(d, t));
await loading.set(0.6, 'Loading sky');
const hf = await Heightfield.load(), meta = hf.meta, view = { x: meta.view[0], z: meta.view[1], az: meta.viewAz };
// Mulai tepat di garis air: maju dari titik awal sampai menyentuh danau, lalu mundur sedikit.
{ const a = THREE.MathUtils.degToRad(view.az); let t = -15; while (hf.height(view.x + Math.sin(a) * t, view.z - Math.cos(a) * t) > 0.06 && t < 60) t += 0.25; t -= 0.8; view.x += Math.sin(a) * t; view.z -= Math.cos(a) * t; }

const trail = new Trail(hf);
const [lightFar, sky, skyEnv, skyInfo] = await Promise.all([loadTexture('terrain/light_far.webp', { srgb: false, repeat: false, flipY: false }), loadTexture('sky/cloud_top.webp', { srgb: false, anisotropy: 1 }), loadHDR('sky/cloud_1k.hdr'), loadJSON('sky/cloud.json')]);
const env = createEnvironment({ lightFar, farHalf: hf.far.half, sunDir: meta.sun });
scene.fogNode = env.atmosphere;

// Putar langit supaya matahari di foto langit searah dengan cahaya matahari.
const rot = Math.atan2(meta.sun[2], meta.sun[0]) - (skyInfo.sunU - 0.5) * Math.PI * 2;
sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; sky.wrapT = THREE.ClampToEdgeWrapping;
scene.backgroundNode = cloudSky(sky, skyInfo.scale * 1.2, rot, meta.sun);
scene.environment = skyEnv; scene.environmentIntensity = CONFIG.envIntensity; scene.environmentRotation.y = rot;

const sun = new THREE.DirectionalLight(0xffffff, 1), sunV = new THREE.Vector3(...meta.sun);
sun.colorNode = env.sunCol.mul(env.sunlight());
sun.castShadow = true; sun.shadow.mapSize.set(CONFIG.shadow.size, CONFIG.shadow.size);
Object.assign(sun.shadow.camera, { left: -CONFIG.shadow.half, right: CONFIG.shadow.half, top: CONFIG.shadow.half, bottom: -CONFIG.shadow.half, near: 1, far: 320 });
sun.shadow.normalBias = 0.06; sun.shadow.bias = -0.0004; sun.shadow.radius = 2;
sun.shadow.camera.layers.enable(LAYER.proxy); camera.layers.enable(LAYER.main);
scene.add(sun, sun.target);

const terrain = await createTerrain(hf, env, view, trail, (f) => loading.set(0.62 + f * 0.1, 'Loading mountains'));
await loading.set(0.72, 'Loading forest');
const forest = await Forest.create(renderer, hf, env);
// Jalan setapak bebas pohon, dan di depan tiap tempat duduk pandangan ke danau terbuka.
forest.clear((x, z, o) => { const d = trail.distance(x, z); if (Math.abs(d) < 1.3 + o.B[0] * 0.02) return true; return d < 1 && d > -40 && SEATS.some((g) => Math.abs(((Math.atan2(z - LAKE.z, x - LAKE.x) * 180 / Math.PI - g + 540) % 360) - 180) < 6.5); });
await loading.set(0.78, 'Loading lake');
const shore = await createShore(hf, env, view, forest, trail);
{ const a = THREE.MathUtils.degToRad(view.az), fx = Math.sin(a), fz = -Math.cos(a); forest.clear((x, z) => { const dx = x - view.x, dz = z - view.z, f = dx * fx + dz * fz, r = Math.abs(dx * -fz + dz * fx); return Math.hypot(dx, dz) < 4.5 || (f > -2 && f < 45 && r < 4 + f * 0.6) || hf.height(x, z) < 0.25; }); }
const reflection = new PlanarReflection(CONFIG.reflectionScale), water = createWater(env, reflection, forest.wind);
scene.add(terrain, forest.group, shore, water);
// Urutan gambar dari dekat ke jauh: pohon dekat, benda tepi danau, pohon jauh, lalu tanah dan gunung.
// Piksel tanah yang tertutup pohon tidak ikut dihitung. Semua mesh berpusat di (0,0,0), jadi three tidak bisa mengurutkannya sendiri.
forest.group.children.forEach((m) => { m.renderOrder = -2; });
forest.meshes.forEach((l, i) => l.forEach((m) => m.order([-6, -4, -3, -2, -5][i])));
shore.children.forEach((m) => { m.renderOrder = -5.5; });
reflection.camera.layers.enable(LAYER.proxy);
reflection.hidden.push(water);
for (let x = -205; x <= 165; x += 8) for (let z = -205; z <= 165; z += 8) if (hf.height(x, z) < 0.1) reflection.cells.push([x, z]);

const player = new Player(camera, renderer.domElement, hf, shore.userData.colliders, forest);
const settle = () => { forest.update(camera.position, true); shore.userData.settle(camera.position); terrain.userData.settle(camera.position); };
player.place(view.x, view.z, view.az, 0.02); settle();
const eye = new EyeAdaptation(renderer, CONFIG.exposure, forest);
const ambience = new Ambience(forest);
{ let n = 0; await ambience.load(() => loading.set(0.8 + Math.min(0.05, ++n * 0.005), 'Loading sounds')); }
player.onStep = (g) => { ambience.step(g); if (g < 0.01) water.userData.ring(camera.position.x, camera.position.z, 0.2); };
const postOpts = (name) => {
  const q = QUALITY[name];
  return { ao: qa.get('ao') !== '0' && q.ao, taa: qa.get('taa') !== '0' && q.taa, bloom: qa.get('bloom') !== '0' && q.bloom };
};
const initialQuality = (qa.get('quality') && qa.get('quality') in QUALITY) ? qa.get('quality') : loadQuality();
let quality = initialQuality, postCfg = postOpts(quality);
let post = createPost(renderer, scene, camera, postCfg);

const L = new THREE.Vector3();
function frame() {
  if (tick++ % 2 === 0 || filming) sun.shadow.needsUpdate = true; // matahari diam: bayangan cukup diperbarui selang satu frame
  forest.update(camera.position);
  // Geser peta bayangan per langkah tetap supaya tepi bayangan tidak bergetar.
  const snap = (2 * CONFIG.shadow.half) / sun.shadow.mapSize.x * 8;
  const f = camera.getWorldDirection(L).multiplyScalar(28);
  sun.target.position.set(Math.round((camera.position.x + f.x) / snap) * snap, 2, Math.round((camera.position.z + f.z) / snap) * snap);
  sun.position.copy(sun.target.position).addScaledVector(sunV, 150); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  // Di dalam hutan yang rapat air hanya terlihat di sela pohon: pantulan bergantian dengan peta bayangan, satu frame satu.
  const skip = !filming && !paused && eye.goal > 1.45 && tick % 2 === 1;
  if (!off.has('pantulan') && reflection.scale > 0 && !skip && reflection.seen(camera)) reflection.render(renderer, scene, camera);
  post.render();
}
sun.shadow.autoUpdate = false; let tick = 0, filming = false, started = false, pendingQuality = null;
const off = new Set((qa.get('off') ?? '').split(',')); // matikan bagian untuk mengukur bebannya
const stats = new StatsPanel(renderer, { resolution, camera, forest, view }); bindVolumeKeys(ambience);
const touchControls = touch ? new TouchControls(player) : null;
const fpsGuard = new LowFpsGuard();
const toastEl = document.getElementById('toast'), fpsNotice = document.getElementById('fps-notice'), fpsText = document.getElementById('fps-text'), fpsSwitch = document.getElementById('fps-switch'), fpsDismiss = document.getElementById('fps-dismiss');
let toastTimer;
const showToast = (msg) => { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1400); };
const hideFpsNotice = () => { pendingQuality = null; fpsNotice.hidden = true; };
const showFpsNotice = (target) => { pendingQuality = target; fpsText.textContent = `Low frame rate. Switch to ${QUALITY[target].label}?`; fpsSwitch.textContent = touch ? 'Switch' : 'Switch (L)'; fpsDismiss.textContent = touch ? 'Dismiss' : 'Dismiss (X)'; fpsNotice.hidden = false; };
const syncQualityButtons = () => { document.querySelectorAll('#quality-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.quality === quality)); };

function applyQuality(name, { save = true, toast = false, redraw = true } = {}) {
  if (!(name in QUALITY)) return;
  const q = QUALITY[name];
  quality = name;
  if (save) saveQuality(name);
  reflection.scale = q.reflectionScale;
  water.userData.setReflection(q.reflectionScale > 0);
  resolution.configure(q.maxPixels, q.minScale);
  forest.setLodScale(q.lodScale, camera.position);
  if (sun.shadow.mapSize.x !== q.shadowSize) {
    sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    sun.shadow.needsUpdate = true;
  }
  const nextPost = postOpts(name);
  if (nextPost.ao !== postCfg.ao || nextPost.taa !== postCfg.taa || nextPost.bloom !== postCfg.bloom) {
    post.dispose?.();
    postCfg = nextPost;
    post = createPost(renderer, scene, camera, postCfg);
  }
  fpsGuard.resetTier();
  hideFpsNotice();
  syncQualityButtons();
  if (toast) showToast(`Quality: ${q.label}`);
  if (redraw && paused) frame();
}
applyQuality(initialQuality, { save: false, redraw: false });

let lastT = performance.now(); const H = (x, z) => hf.height(x, z);
const loop = () => {
  const t = performance.now(), real = (t - lastT) / 1000, dt = Math.min(0.05, real); lastT = t;
  player.update(dt); shore.userData.update(camera.position); terrain.userData.update(camera.position);
  eye.update(dt, camera); ambience.update(dt, camera, hf); water.userData.update(dt, camera, H); resolution.update(dt);
  stats.run(frame, real);
  const suggest = fpsGuard.update(real, { quality, ignore: !started || paused || filming || document.hidden });
  if (suggest) showFpsNotice(suggest);
};

// Pemanasan: gambar sungguhan ke segala arah supaya semua shader dan tekstur sudah di GPU sebelum pemain masuk.
// Material dimunculkan satu per satu (lewat layer) supaya kompilasi shader terbagi dan bilah progres terus bergerak.
await uploadTextures(renderer, (f) => loading.set(0.85 + f * 0.04, 'Almost ready'));
{
  const compile = compileInBackground(renderer, scene);
  const groups = new Map();
  scene.traverse((o) => { if (o.isMesh) { const g = groups.get(o.material) ?? []; g.push({ o, mask: o.layers.mask, cull: o.frustumCulled }); groups.set(o.material, g); o.layers.mask = 0; } });
  const list = [...groups.values()], dirs = 8, total = list.length + 1 + dirs; let n = 0;
  const step = async () => {
    await loading.set(0.89 + (n++ / total) * 0.11, 'Almost ready');
    frame(); frame(); // dua frame: peta bayangan hanya digambar selang satu frame
    if (compile.pending) { await compile.ready(); frame(); frame(); } // sekarang semuanya sungguh digambar
    await renderer.backend.device.queue.onSubmittedWorkDone();
  };
  await step();
  for (const g of list) {
    g.forEach(({ o, mask }) => { o.layers.mask = mask; o.frustumCulled = false; });
    await step();
    g.forEach(({ o, cull }) => { o.frustumCulled = cull; });
  }
  for (let i = 1; i <= dirs; i++) {
    player.place(view.x, view.z, view.az + (i / dirs) * 360, 0.02); forest.update(camera.position, true);
    await step();
  }
  compile.stop();
}
releaseAssets(); booted = true;
lastT = performance.now(); resolution.reset(); renderer.setAnimationLoop(loop);

const intro = document.getElementById('intro'), enter = document.getElementById('enter');
const soundBtn = document.getElementById('sound-toggle'), settingsBtn = document.getElementById('settings-btn'), fsBtn = document.getElementById('fs-btn'), resumeBtn = document.getElementById('resume');
let lastVolume = ambience.volume || 0.5;
const syncSoundBtn = () => { if (!soundBtn) return; const on = ambience.volume > 0; soundBtn.textContent = on ? 'On' : 'Off'; soundBtn.classList.toggle('active', on); };
const canFullscreen = !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
const syncFsBtn = () => {
  if (!fsBtn) return;
  fsBtn.hidden = !canFullscreen;
  const active = !!document.fullscreenElement;
  fsBtn.classList.toggle('active', active);
  fsBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Fullscreen');
};
syncSoundBtn(); syncQualityButtons(); syncFsBtn();

loading.ready('A quiet walk around the lake. Best with headphones.');
enter.onclick = () => { started = true; intro.classList.add('gone'); ambience.start(); fpsGuard.reset(); if (touch) touchControls.setEnabled(true); else lock(); };
renderer.domElement.onclick = () => { if (!started) return; if (touch) { if (paused) pause(false); } else lock(); };
if (settingsBtn) settingsBtn.onclick = (e) => { e.stopPropagation(); pause(true); };
if (fsBtn) fsBtn.onclick = async (e) => {
  e.stopPropagation();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { /* abaikan bila ditolak browser */ }
  syncFsBtn();
};
document.addEventListener('fullscreenchange', syncFsBtn);
if (resumeBtn) resumeBtn.onclick = (e) => { e.stopPropagation(); pause(false); };
if (soundBtn) soundBtn.onclick = (e) => { e.stopPropagation(); if (ambience.volume > 0) { lastVolume = ambience.volume; ambience.setVolume(0); } else ambience.setVolume(lastVolume); syncSoundBtn(); };
document.querySelectorAll('#quality-seg .seg-btn').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); applyQuality(b.dataset.quality, { save: true, toast: true }); }; });
fpsSwitch.onclick = (e) => { e.stopPropagation(); if (pendingQuality) applyQuality(pendingQuality, { save: true, toast: true }); };
fpsDismiss.onclick = (e) => { e.stopPropagation(); fpsGuard.dismiss(); hideFpsNotice(); };
addEventListener('keydown', (e) => {
  if (!pendingQuality || e.ctrlKey || e.metaKey) return;
  if (e.code === 'KeyL') applyQuality(pendingQuality, { save: true, toast: true });
  else if (e.code === 'KeyX') { fpsGuard.dismiss(); hideFpsNotice(); }
});
// Sesaat setelah Esc, browser menolak mengunci kursor lagi. Coba ulang sebentar supaya klik pemain tidak terasa hilang.
async function lock(tries = 6) {
  try { await renderer.domElement.requestPointerLock(); } catch { if (tries > 1) setTimeout(() => lock(tries - 1), 300); }
}
// Esc selalu dipakai browser untuk melepas kursor dan tidak sampai ke halaman, jadi lepasnya kursor itulah tanda jeda.
// Saat jeda gambar terakhir tetap di layar, tetapi dunia, suara, dan GPU berhenti.
function pause(on) {
  if (on === paused || filming) return; paused = on;
  document.getElementById('pause').hidden = !on; player.resetInput(); ambience.pause(on);
  if (touch) touchControls.setEnabled(!on && started);
  if (on) { hideFpsNotice(); syncSoundBtn(); } else fpsGuard.reset(3);
  lastT = performance.now(); renderer.setAnimationLoop(on ? null : loop);
}
document.addEventListener('pointerlockchange', () => { if (!touch) pause(document.pointerLockElement !== renderer.domElement); });
document.addEventListener('visibilitychange', () => { if (document.hidden && started) pause(true); });

// Alat uji: dipakai tools/qa/shot.mjs.
window.__qa = {
  wind: () => ({ terlindung: +ambience.shelter.toFixed(2), angin: +ambience.beds.angin.gain.value.toFixed(3) }), trees: () => forest.near.filter((t) => t.B[0] > 13).map((t) => [t.x, t.z, t.B[0], t.B[1]]), go: (x, z, az, pitch = 0.03) => { player.place(x, z, az, pitch); settle(); eye.snap(camera); }, trail: (deg, side) => trail.point(deg, side), height: (x, z) => hf.height(x, z), 
  floating: () => scanFloating(shore, (x, z) => hf.height(x, z)),
  // Kamera bebas untuk video dan uji jalan: satu panggilan = satu frame sepanjang `dt` detik.
  film(dt, pos, look, fov = 50) {
    if (!filming) { renderer.setAnimationLoop(null); intro.style.display = 'none'; filming = true; }
    camera.position.set(...pos); camera.lookAt(...look); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    forest.update(camera.position); shore.userData.update(camera.position); terrain.userData.update(camera.position);
    eye.update(dt, camera); ambience.update(dt, camera, hf); water.userData.update(dt, camera, H); frame();
  },
  settle(pos) { camera.position.set(...pos); settle(); }, fullSize: () => { resolution.max = resolution.scale = 1; renderer.setPixelRatio(1); }, splash: (x, z, p) => water.userData.ring(x, z, p), canvas: renderer.domElement, info: renderer.info,
  panel: () => { stats.toggle(); }, resume: () => { lastT = performance.now(); renderer.setAnimationLoop(loop); },
  audio: () => ({ beds: Object.keys(ambience.beds), birds: ambience.birds.length, state: ambience.ctx?.state, dB: ambience.meter && ambience.level() }), ring: (x, z, p) => { water.userData.ring(x, z, p); water.userData.update(1.6, camera, () => 1); }, scale: () => resolution.scale, camera,
  stats: () => ({ forest: forest.stats, shore: shore.userData.stats, view }),
  async pose(right, fwd, yawOff = 0, pitch = 0.02, up = 0) {
    intro.style.display = 'none'; const a = THREE.MathUtils.degToRad(view.az), fx = Math.sin(a), fz = -Math.cos(a);
    renderer.setAnimationLoop(null);
    player.place(view.x - fz * right + fx * fwd, view.z + fx * right + fz * fwd, view.az + yawOff, pitch); camera.position.y += up; camera.updateMatrixWorld(); settle(); eye.snap(camera);
  },
  toggle(list) {
    off.clear(); list.forEach((k) => off.add(k));
    const on = (k) => !off.has(k);
    sun.castShadow = on('bayangan'); shore.visible = on('tepi'); shore.children.forEach((m) => { m.visible = on(m.name); }); terrain.visible = on('terrain'); water.visible = on('air');
    forest.meshes.forEach((l, i) => l.forEach((m) => m.show(on('pohon' + i)))); forest.group.children.filter((m) => m.material === forest.impostor).forEach((m) => { m.visible = on('impostor'); });
  },
  zoom(f) { camera.fov = f; camera.updateProjectionMatrix(); },
  quality: (q) => applyQuality(q, { save: false, redraw: true }),
  getQuality: () => quality,
  measure(n = 90, warm = 40) {
    const timer = new THREE.GPUTimer(renderer), g = [], c = []; let i = 0, fl = 0, t0;
    return new Promise((res, rej) => renderer.setAnimationLoop(() => {
      if (fl >= 3 || i >= warm + n) return; const m = i++ >= warm, last = i === warm + n; if (i === warm + 1) t0 = performance.now();
      fl++; timer.begin(); const a = performance.now(); frame(); const d = performance.now() - a;
      timer.end().then((r) => { fl--; if (m && r) { g.push(r.delta); c.push(d); } if (last) { const wall = (performance.now() - t0) / n; renderer.setAnimationLoop(() => frame()); g.sort((x, y) => x - y); c.sort((x, y) => x - y); res({ gpu: +g[g.length >> 1]?.toFixed(2), p95: +g[(g.length * 0.95) | 0]?.toFixed(2), cpu: +c[c.length >> 1]?.toFixed(2), fps: Math.round(1000 / wall) }); } }, rej);
    }));
  },
};
