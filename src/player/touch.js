/**
 * Kontrol sentuh untuk HP/tablet: sisi kiri = joystick jalan (tarik penuh untuk lebih cepat),
 * sisi kanan = geser jari untuk menengok. Keduanya bisa dipakai bersamaan.
 */
export class TouchControls {
  constructor(player) {
    this.player = player;
    this.enabled = false;
    this.moveId = null;
    this.lookId = null;
    this.origin = { x: 0, y: 0 };
    this.last = { x: 0, y: 0 };
    this.radius = 52;

    this.el = document.getElementById('touch-ui');
    this.base = document.getElementById('joy-base');
    this.knob = document.getElementById('joy-knob');

    const opts = { passive: false };
    window.addEventListener('touchstart', (e) => this._start(e), opts);
    window.addEventListener('touchmove', (e) => this._move(e), opts);
    window.addEventListener('touchend', (e) => this._end(e), opts);
    window.addEventListener('touchcancel', (e) => this._end(e), opts);
    window.addEventListener('resize', () => this._reset());
    window.addEventListener('orientationchange', () => this._reset());
    window.addEventListener('blur', () => this._reset());
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.el) this.el.hidden = !on;
    if (!on) this._reset();
  }

  _reset() {
    this.moveId = null;
    this.lookId = null;
    this.player.move.x = 0;
    this.player.move.y = 0;
    this.player.move.fast = false;
    if (this.base) this.base.classList.remove('active');
    if (this.knob) this.knob.style.transform = 'translate(0px, 0px)';
  }

  _isUi(target) {
    return !!(target && target.closest && target.closest('button, #pause, #intro, #fps-notice'));
  }

  _start(e) {
    if (!this.enabled) return;
    let handled = false;
    const half = window.innerWidth * 0.5;
    for (const t of e.changedTouches) {
      if (this._isUi(t.target)) continue;
      if (t.clientX < half) {
        if (this.moveId !== null) continue;
        this.moveId = t.identifier;
        // Titik sentuh awal jadi pusat netral supaya sentuhan di kiri atas tidak langsung lari kencang.
        this.origin.x = t.clientX;
        this.origin.y = t.clientY;
        this.base.classList.add('active');
        this._updateStick(t.clientX, t.clientY);
        handled = true;
      } else if (this.lookId === null) {
        this.lookId = t.identifier;
        this.last.x = t.clientX;
        this.last.y = t.clientY;
        handled = true;
      }
    }
    if (handled) e.preventDefault();
  }

  _move(e) {
    if (!this.enabled) return;
    let handled = false;
    for (const t of e.changedTouches) {
      if (t.identifier === this.moveId) {
        this._updateStick(t.clientX, t.clientY);
        handled = true;
      } else if (t.identifier === this.lookId) {
        const dx = t.clientX - this.last.x, dy = t.clientY - this.last.y;
        this.last.x = t.clientX; this.last.y = t.clientY;
        this.player.lookBy(dx * 2.2, dy * 2.2);
        handled = true;
      }
    }
    if (handled) e.preventDefault();
  }

  _end(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this.moveId) {
        this.moveId = null;
        this.player.move.x = 0;
        this.player.move.y = 0;
        this.player.move.fast = false;
        if (this.base) this.base.classList.remove('active');
        if (this.knob) this.knob.style.transform = 'translate(0px, 0px)';
      } else if (t.identifier === this.lookId) {
        this.lookId = null;
      }
    }
  }

  _updateStick(cx, cy) {
    let dx = cx - this.origin.x, dy = cy - this.origin.y;
    const d = Math.hypot(dx, dy), r = this.radius;
    if (d > r) { dx = (dx / d) * r; dy = (dy / d) * r; }
    if (this.knob) this.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const norm = Math.min(1, d / r);
    // Deadzone kecil supaya sentuhan diam tidak membuat pemain bergeser.
    if (norm < 0.12) {
      this.player.move.x = 0; this.player.move.y = 0; this.player.move.fast = false;
      return;
    }
    this.player.move.x = dx / r;
    this.player.move.y = -dy / r;
    this.player.move.fast = norm > 0.88;
  }
}
