/**
 * Mode offline "Belajar Pecahan":
 * 1. Mendaftarkan service worker
 * 2. Indikator koneksi dan nilai yang belum terkirim (antreannya diurus Firestore, lihat awan.js)
 * 3. Tombol "Pasang di HP" dan pesan video offline
 */
(function () {
  'use strict';

  // ── Indikator ──
  const BATAS_LAMBAT = 20000; // HP tanpa kuota sering tetap dianggap "online"
  const elStatus = document.getElementById('netStatus');
  let pesanSiap = ''; // pesan sementara saat aplikasi pertama kali disimpan ke HP
  let mulaiKirim = 0;

  function tampilkanStatus() {
    if (!elStatus) return;
    const { mengirim, dititip, guru } = window.PecahanAwan
      ? window.PecahanAwan.statusKirim()
      : { mengirim: 0, dititip: 0, guru: 0 };
    const jumlah = mengirim + dititip;
    if (!mengirim || !navigator.onLine) mulaiKirim = 0;
    else if (!mulaiKirim) {
      mulaiKirim = Date.now();
      setTimeout(tampilkanStatus, BATAS_LAMBAT + 100);
    }

    let state = 'online';
    let teks;
    if (guru) {
      state = navigator.onLine ? 'wait' : 'offline';
      teks = 'Menyimpan perubahan guru, jangan tutup dulu...';
    } else if (!navigator.onLine) {
      state = 'offline';
      teks = jumlah ? `Offline – ${jumlah} nilai menunggu di HP` : 'Offline – nilai disimpan di HP';
    } else if (pesanSiap) {
      state = 'wait';
      teks = pesanSiap;
    } else if (jumlah === 0) {
      teks = 'Online – nilai terkirim';
    } else if (dititip || Date.now() - mulaiKirim > BATAS_LAMBAT) {
      state = 'offline';
      teks = `${jumlah} nilai belum terkirim – aman di HP`;
    } else {
      state = 'wait';
      teks = 'Online – mengirim nilai...';
    }
    elStatus.dataset.state = state;
    if (elStatus.textContent !== teks) elStatus.textContent = teks;
  }

  window.addEventListener('pecahan:awan', tampilkanStatus);
  window.addEventListener('online', () => { tampilkanStatus(); cobaVideoLagi(); });
  window.addEventListener('offline', () => { tampilkanStatus(); periksaVideo(); });

  // ── Service worker ──
  if ('serviceWorker' in navigator) {
    const pertamaKali = !navigator.serviceWorker.controller;
    const selesai = (pesan) => {
      pesanSiap = pesan;
      tampilkanStatus();
      if (pesan) setTimeout(() => selesai(''), 6000);
    };
    if (pertamaKali) pesanSiap = 'Menyimpan aplikasi ke HP, tunggu ya...';

    navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).then((reg) => {
      if (!pertamaKali) return;
      if (reg.active) { selesai(''); return; }
      const sw = reg.installing || reg.waiting;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'activated') selesai('Siap dipakai tanpa internet!');
        if (sw.state === 'redundant') selesai('Belum tersimpan. Muat ulang saat internet lancar.');
      });
    }).catch(() => selesai(''));

    // Minta browser tidak menghapus nilai dan aplikasi saat memori HP hampir penuh.
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  // ── Tombol "Pasang di HP" ──
  const btnPasang = document.getElementById('btnPasangApp');
  const petunjukPasang = document.getElementById('petunjukPasang');
  let tawaranPasang = null;

  if (btnPasang && petunjukPasang) {
    const sudahTerpasang = window.matchMedia('(display-mode: standalone)').matches;
    btnPasang.hidden = sudahTerpasang;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      tawaranPasang = e;
    });
    window.addEventListener('appinstalled', () => {
      btnPasang.hidden = true;
      petunjukPasang.hidden = true;
    });
    btnPasang.addEventListener('click', () => {
      if (tawaranPasang) {
        tawaranPasang.prompt();
        tawaranPasang = null; // hanya bisa dipakai sekali
      } else {
        petunjukPasang.hidden = !petunjukPasang.hidden;
      }
    });
  }

  // ── Video saat offline ──
  const video = document.getElementById('materiVideoPlayer');
  const pesanVideo = document.getElementById('videoOfflineMsg');
  const bingkaiVideo = video ? video.closest('.vm-player-wrapper') : null;

  function tampilkanPesanVideo(tampil) {
    if (!pesanVideo || !bingkaiVideo) return;
    pesanVideo.hidden = !tampil;
    bingkaiVideo.hidden = tampil;
  }

  function periksaVideo() {
    // Bagian yang sudah termuat tetap boleh ditonton.
    if (video && !navigator.onLine && video.readyState < 3) tampilkanPesanVideo(true);
  }

  function cobaVideoLagi() {
    if (!video || !pesanVideo || pesanVideo.hidden) return;
    tampilkanPesanVideo(false);
    video.load();
  }

  if (video) {
    const sumber = video.querySelectorAll('source');
    sumber[sumber.length - 1].addEventListener('error', () => tampilkanPesanVideo(true));
    video.addEventListener('error', () => tampilkanPesanVideo(true));
    video.addEventListener('waiting', periksaVideo);
    periksaVideo();
    // Kuota yang baru aktif tidak selalu memicu event "online", jadi coba lagi saat tab Video dibuka.
    const tabVideo = document.querySelector('[data-tab="materiVideo"]');
    if (tabVideo) tabVideo.addEventListener('click', () => { if (navigator.onLine) cobaVideoLagi(); });
  }

  tampilkanStatus();
})();
