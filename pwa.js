/**
 * Mode offline "Belajar Pecahan":
 * 1. Mendaftarkan service worker
 * 2. Antrean nilai: disimpan di HP, dikirim ke Google Sheets guru saat ada internet
 * 3. Indikator koneksi, tombol "Pasang di HP", dan pesan video offline
 * Dimuat setelah nilai.js dan sebelum script.js, yang memakai window.PecahanSync.
 */
(function () {
  'use strict';

  const Data = window.PecahanData;
  const KEY_KUNCI = 'pecahan_seru_kunci_guru_v1';
  const TERKIRIM = 'terkirim';
  const MAKS_PER_KIRIM = 50; // sama dengan batas di Kode.gs

  const urlNilai = (window.PECAHAN_URL_NILAI || '').trim();
  const aktif = urlNilai !== '';

  const bacaNilai = Data.bacaNilai;
  const tulisNilai = Data.tulisNilai;
  const perluDikirim = (r) => r.kirim !== TERKIRIM;

  async function panggilServer(isi) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      // text/plain menghindari pemeriksaan CORS awal yang tidak didukung Apps Script.
      const res = await fetch(urlNilai, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(isi),
        signal: ctrl.signal
      });
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // ── Antrean kirim (siswa) ──
  let sedangKirim = false;
  let gagalKirim = false;

  async function kirimAntrean() {
    if (!aktif || sedangKirim || !navigator.onLine) {
      tampilkanStatus();
      return;
    }
    sedangKirim = true;
    try {
      let antrean;
      while ((antrean = bacaNilai().filter(perluDikirim).slice(0, MAKS_PER_KIRIM)).length > 0) {
        tampilkanStatus();
        const nilai = antrean.map(({ role, kirim, ...isi }) => isi);
        const hasil = await panggilServer({ aksi: 'kirim', nilai });
        if (!hasil || !hasil.ok || !Array.isArray(hasil.diterima)) throw new Error('Nilai ditolak server');

        const diterima = new Set(hasil.diterima.map(String));
        if (!antrean.some((r) => diterima.has(String(r.id)))) throw new Error('Tidak ada nilai yang diterima');
        // Baca ulang: bisa saja ada nilai baru selama proses kirim.
        tulisNilai(bacaNilai().map((r) => (diterima.has(String(r.id)) ? { ...r, kirim: TERKIRIM } : r)));
      }
      gagalKirim = false;
    } catch (e) {
      gagalKirim = true; // tetap di antrean, dicoba lagi nanti
    } finally {
      sedangKirim = false;
      tampilkanStatus();
    }
  }

  // ── Ambil nilai (guru): internet dulu, kalau gagal panel memakai salinan di perangkat ──
  async function ambilNilai(tanyaKunci) {
    if (!aktif) return { ok: false, pesan: 'Pengiriman nilai belum diatur.' };
    const kunci = mintaKunci(tanyaKunci);
    if (!kunci) return { ok: false, pesan: '' };
    if (Data.bacaPengaturan().belumTerkirim) await kirimPengaturan(false);

    let hasil;
    try {
      hasil = await panggilServer({ aksi: 'baca', kunci });
    } catch (e) {
      return { ok: false, pesan: 'Belum bisa mengambil nilai. Periksa internet, lalu coba lagi.' };
    }
    if (!hasil || !hasil.ok || !Array.isArray(hasil.nilai)) {
      if (hasil && hasil.pesan === 'kunci salah') {
        localStorage.removeItem(KEY_KUNCI);
        return { ok: false, pesan: 'Kunci guru salah. Silakan coba lagi.' };
      }
      return { ok: false, pesan: 'Data dari Google Sheets tidak bisa dibaca.' };
    }
    localStorage.setItem(KEY_KUNCI, kunci);

    // Data dari internet dibersihkan oleh normalkan() sebelum ditampilkan di panel.
    const gabungan = new Map(bacaNilai().map((r) => [r.id, r]));
    hasil.nilai.map((r) => Data.normalkan({ ...r, kirim: TERKIRIM })).forEach((r) => gabungan.set(r.id, r));
    tulisNilai([...gabungan.values()]);
    if (hasil.pengaturan && !Data.bacaPengaturan().belumTerkirim) Data.tulisPengaturan(hasil.pengaturan);
    tampilkanStatus();
    return { ok: true, pesan: `${hasil.nilai.length} nilai berhasil diambil.` };
  }

  function mintaKunci(tanya) {
    const kunci = localStorage.getItem(KEY_KUNCI);
    return kunci || (tanya ? (prompt('Masukkan kunci guru:') || '').trim() : '');
  }

  // ── Pengaturan kuis & daftar kelas ──
  async function kirimPengaturan(tanyaKunci) {
    if (!aktif) return { ok: false, pesan: 'Tersimpan di perangkat ini saja. HP siswa belum terhubung.' };
    const gagal = { ok: false, pesan: 'Tersimpan di perangkat ini, tetapi belum terkirim ke HP siswa.' };
    const kunci = mintaKunci(tanyaKunci);
    if (!kunci) return gagal;
    const dikirim = Data.bacaPengaturan();
    try {
      const hasil = await panggilServer({
        aksi: 'simpanPengaturan', kunci, pengaturan: { waktu: dikirim.waktu, daftar: dikirim.daftar }
      });
      if (!hasil || !hasil.ok) {
        if (hasil && hasil.pesan === 'kunci salah') {
          localStorage.removeItem(KEY_KUNCI);
          gagal.pesan += ' Kunci guru salah.';
        }
        return gagal;
      }
    } catch (e) {
      return gagal;
    }
    localStorage.setItem(KEY_KUNCI, kunci);
    const kini = Data.bacaPengaturan();
    // Kalau guru mengubah lagi selama proses kirim, perubahan itu tetap menunggu dikirim.
    if (JSON.stringify(kini) === JSON.stringify(dikirim)) Data.tulisPengaturan({ ...kini, belumTerkirim: false });
    return { ok: true, pesan: 'Pengaturan tersimpan dan terkirim ke HP siswa.' };
  }

  // HP siswa hanya menerima waktu dan nomor absen. Nama siswa tidak dibuka tanpa kunci guru.
  async function ambilPengaturan() {
    if (!aktif || !navigator.onLine || localStorage.getItem(KEY_KUNCI) || Data.bacaPengaturan().belumTerkirim) return;
    try {
      const hasil = await panggilServer({ aksi: 'pengaturan' });
      if (!hasil || !hasil.ok || !hasil.pengaturan || !Array.isArray(hasil.pengaturan.absen)) return;
      Data.tulisPengaturan({
        waktu: hasil.pengaturan.waktu,
        daftar: hasil.pengaturan.absen.map((absen) => ({ absen, nama: Data.namaSiswa(absen) }))
      });
    } catch (e) {
      // Tanpa internet: pakai pengaturan terakhir yang tersimpan di HP.
    }
  }

  // ── Indikator ──
  const elStatus = document.getElementById('netStatus');
  let pesanSiap = ''; // pesan sementara saat aplikasi pertama kali disimpan ke HP

  function tampilkanStatus() {
    if (!elStatus) return;
    const jumlah = bacaNilai().filter(perluDikirim).length;
    let state = 'online';
    let teks;
    if (!navigator.onLine) {
      state = 'offline';
      teks = 'Offline – nilai disimpan di HP';
    } else if (pesanSiap) {
      state = 'wait';
      teks = pesanSiap;
    } else if (!aktif) {
      teks = 'Online – nilai disimpan di HP';
    } else if (jumlah === 0) {
      teks = 'Online – nilai terkirim';
    } else if (gagalKirim && !sedangKirim) {
      state = 'offline';
      teks = `${jumlah} nilai belum terkirim – aman di HP`;
    } else {
      state = 'wait';
      teks = 'Online – mengirim nilai...';
    }
    elStatus.dataset.state = state;
    if (elStatus.textContent !== teks) elStatus.textContent = teks;
  }

  window.addEventListener('online', () => { kirimAntrean(); ambilPengaturan(); cobaVideoLagi(); });
  window.addEventListener('offline', () => { tampilkanStatus(); periksaVideo(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { kirimAntrean(); ambilPengaturan(); }
  });
  // HP tanpa kuota sering tetap dianggap "online", jadi antrean dicoba lagi secara berkala.
  setInterval(() => {
    if (aktif && bacaNilai().some(perluDikirim)) kirimAntrean();
  }, 60000);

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

  window.PecahanSync = { aktif, kirimAntrean, ambilNilai, kirimPengaturan };
  kirimAntrean();
  ambilPengaturan();
})();
