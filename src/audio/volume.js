/** Tombol − dan + mengatur volume, M membisukan. Nilai baru ditampilkan sebentar di layar. */
export function bindVolumeKeys(ambience) {
  const toast = document.getElementById('toast'); let hide, before = 0.8;
  const set = (v) => {
    ambience.setVolume(v); toast.textContent = ambience.volume ? `Volume ${Math.round(ambience.volume * 100)}%` : 'Suara mati';
    toast.classList.add('show'); clearTimeout(hide); hide = setTimeout(() => toast.classList.remove('show'), 1200);
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === '-' || e.key === '_') set(ambience.volume - 0.1);
    else if (e.key === '+' || e.key === '=') set(ambience.volume + 0.1);
    else if (e.code === 'KeyM') { if (ambience.volume) { before = ambience.volume; set(0); } else set(before); }
  });
}
