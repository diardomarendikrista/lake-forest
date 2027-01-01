import * as THREE from 'three/webgpu';

/**
 * Pantulan planar di bidang y = 0.
 * ReflectorNode bawaan three r188 tidak menangani reversedDepthBuffer (objek hilang dari pantulan),
 * jadi bidang potong miringnya dihitung sendiri di sini.
 */
export class PlanarReflection {
  constructor(scale) {
    this.scale = scale;
    this.target = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camera = new THREE.PerspectiveCamera();
    this.camera.matrixAutoUpdate = false;
    this.hidden = [];
    // Titik-titik permukaan air. Bila tidak satu pun masuk layar, pantulan tidak perlu digambar.
    this.cells = [];
    this._frustum = new THREE.Frustum(); this._vp = new THREE.Matrix4(); this._ball = new THREE.Sphere(new THREE.Vector3(), 8);
    this._size = new THREE.Vector2();
    this._plane = new THREE.Plane();
    this._mirror = new THREE.Matrix4().makeScale(1, -1, 1);
    this._flip = new THREE.Matrix4().makeScale(1, -1, 1);
  }

  /** Apakah ada permukaan air di dalam layar. */
  seen(main) {
    main.updateMatrixWorld();
    this._frustum.setFromProjectionMatrix(this._vp.multiplyMatrices(main.projectionMatrix, main.matrixWorldInverse), main.coordinateSystem, main.reversedDepth);
    return !this.cells.length || this.cells.some(([x, z]) => { this._ball.center.set(x, 0, z); return this._frustum.intersectsSphere(this._ball); });
  }

  render(renderer, scene, main) {
    renderer.getDrawingBufferSize(this._size).multiplyScalar(this.scale).round();
    if (this.target.width !== this._size.x || this.target.height !== this._size.y) this.target.setSize(this._size.x, this._size.y);
    const c = this.camera;
    main.updateMatrixWorld();
    // Cermin dunia lalu cermin sumbu y kamera: urutan segitiga tetap, gambar terbalik vertikal.
    c.matrixWorld.multiplyMatrices(this._mirror, main.matrixWorld).multiply(this._flip);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.matrix.copy(c.matrixWorld);
    c.matrix.decompose(c.position, c.quaternion, c.scale);
    c.near = main.near; c.far = main.far; c.fov = main.fov; c.aspect = main.aspect;
    c.coordinateSystem = main.coordinateSystem;
    c._reversedDepth = main.reversedDepth;
    c.projectionMatrix.copy(main.projectionMatrix);
    const e = c.projectionMatrix.elements;
    // Offset jitter vertikal ikut terbalik.
    e[9] *= -1;
    const p = this._plane.set(new THREE.Vector3(0, 1, 0), 0.02).applyMatrix4(c.matrixWorldInverse);
    const v = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant);
    const q = new THREE.Vector4((Math.sign(v.x) + e[8]) / e[0], (Math.sign(v.y) + e[9]) / e[5], -1, 1 / main.far);
    v.multiplyScalar(1 / v.dot(q));
    if (main.reversedDepth) { e[2] = -v.x; e[6] = -v.y; e[10] = -1 - v.z; e[14] = -v.w; } else { e[2] = v.x; e[6] = v.y; e[10] = v.z; e[14] = v.w; }
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const was = this.hidden.map((o) => o.visible);
    this.hidden.forEach((o) => { o.visible = false; });
    const auto = renderer.shadowMap.autoUpdate;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(scene, c);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = auto;
    this.hidden.forEach((o, i) => { o.visible = was[i]; });
  }
}
