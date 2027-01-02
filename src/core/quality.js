import { QUALITY } from '../config.js';

export const QUALITIES = ['low', 'medium', 'high'];
const STORAGE_KEY = 'quality';

/** Deteksi perangkat sentuh utama (HP / tablet); laptop layar sentuh dengan mouse tetap dianggap desktop. */
export function isTouchDevice() {
  return window.matchMedia?.('(pointer: coarse)').matches === true;
}

/** Muat preset terakhir yang dipilih pemain; bila belum pernah memilih, selalu mulai dari High. */
export function loadQuality() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in QUALITY) return saved;
  } catch { /* abaikan bila penyimpanan diblokir */ }
  return 'high';
}

export function saveQuality(name) {
  try { localStorage.setItem(STORAGE_KEY, name); } catch { /* abaikan */ }
}

/** Turunkan satu tingkat, atau null bila sudah di tingkat terendah. */
export function stepDownQuality(name) {
  if (name === 'high') return 'medium';
  if (name === 'medium') return 'low';
  return null;
}

/**
 * Pantau FPS setiap ~1 detik. Bila FPS terus di bawah ambang selama beberapa detik berturut-turut,
 * tawarkan turun satu tingkat (High -> Medium -> Low). Abaikan saat jeda, memuat, atau masa tenggang.
 */
export class LowFpsGuard {
  constructor({ lowFps = 28, streakSeconds = 7, graceSeconds = 5 } = {}) {
    Object.assign(this, { lowFps, streakSeconds, graceSeconds });
    this.resetTier();
  }

  /** Reset penuh saat ganti tingkat kualitas (pilihan dismiss pada tingkat lama tidak berlaku lagi). */
  resetTier(grace = this.graceSeconds) {
    this.dismissed = false;
    this.reset(grace);
  }

  /** Reset masa tenggang (misal setelah jeda) tanpa menghapus status dismiss di tingkat saat ini. */
  reset(grace = this.graceSeconds) {
    this.grace = grace;
    this.streak = 0;
    this.frames = 0;
    this.elapsed = 0;
    this.suggested = false;
  }

  dismiss() {
    this.dismissed = true;
    this.suggested = false;
    this.streak = 0;
  }

  /** Panggil tiap frame dengan `dt` nyata (detik). Mengembalikan tingkat tujuan saat perlu tampil popup. */
  update(dt, { quality, ignore }) {
    if (ignore || this.dismissed || this.suggested || quality === 'low') {
      this.streak = 0; this.frames = 0; this.elapsed = 0;
      return null;
    }
    // Abaikan lonjakan dt ekstrem (misal baru bangun dari sleep / pindah tab) supaya tidak memicu popup palsu.
    if (!Number.isFinite(dt) || dt <= 0 || dt > 0.5) {
      this.frames = 0; this.elapsed = 0;
      return null;
    }
    if (this.grace > 0) {
      this.grace = Math.max(0, this.grace - dt);
      return null;
    }
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 1) return null;
    const fps = this.frames / this.elapsed;
    const win = this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    if (fps < this.lowFps) {
      this.streak += win;
      if (this.streak >= this.streakSeconds) {
        const next = stepDownQuality(quality);
        if (next) { this.suggested = true; return next; }
      }
    } else {
      this.streak = 0;
    }
    return null;
  }
}
