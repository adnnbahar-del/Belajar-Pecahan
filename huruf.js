/**
 * Tombol "A+": memperbesar huruf di seluruh aplikasi (disimpan per perangkat).
 * Dimuat di <head> supaya ukuran huruf sudah benar sebelum halaman tampil.
 * Bekerja karena semua ukuran huruf di CSS memakai rem.
 */
(function () {
  'use strict';

  const KEY = 'pecahan_seru_huruf_v1';
  const UKURAN = [
    { persen: 100, nama: 'biasa' },
    { persen: 115, nama: 'besar' },
    { persen: 130, nama: 'sangat besar' }
  ];
  let pilihan = 0;
  try {
    pilihan = Number(localStorage.getItem(KEY)) || 0;
  } catch (e) { /* penyimpanan diblokir: pakai ukuran biasa */ }
  if (!UKURAN[pilihan]) pilihan = 0;

  function terapkan() {
    const { persen, nama } = UKURAN[pilihan];
    document.documentElement.style.fontSize = persen === 100 ? '' : `${persen}%`;
    document.querySelectorAll('.btn-huruf').forEach((b) => {
      b.classList.toggle('besar', pilihan > 0);
      b.setAttribute('aria-label', `Perbesar huruf. Ukuran sekarang: ${nama}`);
    });
  }
  terapkan();

  document.addEventListener('DOMContentLoaded', () => {
    terapkan();
    document.querySelectorAll('.btn-huruf').forEach((b) => b.addEventListener('click', () => {
      pilihan = (pilihan + 1) % UKURAN.length;
      try {
        localStorage.setItem(KEY, String(pilihan));
      } catch (e) { /* ukuran tetap berubah sampai aplikasi ditutup */ }
      terapkan();
      window.dispatchEvent(new Event('resize')); // pion Ular Tangga menyesuaikan letaknya
    }));
  });
})();
