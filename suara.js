/**
 * Suara aplikasi:
 * 1. Pembaca: tombol 🔊 membacakan Materi, Latihan, dan Kuis dengan suara bawaan HP.
 * 2. Musik latar: lagu pendek yang dibuat langsung di HP (tidak ada berkas audio).
 * 3. Panel "Suara" untuk menghidupkan/mematikan musik dan efek suara (disimpan per perangkat).
 *
 * Tombol pembaca cukup ditulis di HTML: <button class="btn-dengar" data-baca="#idTeks, #idPilihan">.
 * Dimuat sebelum script.js.
 */
(function () {
  'use strict';

  const KEY = 'pecahan_seru_suara_v1';
  const atur = { musik: true, efek: true };
  try {
    Object.assign(atur, JSON.parse(localStorage.getItem(KEY)));
  } catch (e) { /* penyimpanan diblokir atau rusak: pakai pengaturan awal */ }

  // =============================================================
  // 1. TEKS → UCAPAN
  // =============================================================
  const SATUAN = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

  // Angka ditulis sebagai kata supaya dibaca sama di semua HP.
  function terbilang(n) {
    const sisa = (bagi) => (n % bagi ? ` ${terbilang(n % bagi)}` : '');
    if (n < 12) return SATUAN[n];
    if (n < 20) return `${SATUAN[n - 10]} belas`;
    if (n < 100) return `${SATUAN[Math.floor(n / 10)]} puluh${sisa(10)}`;
    if (n < 200) return `seratus${sisa(100)}`;
    if (n < 1000) return `${SATUAN[Math.floor(n / 100)]} ratus${sisa(100)}`;
    if (n < 2000) return `seribu${sisa(1000)}`;
    if (n < 1000000) return `${terbilang(Math.floor(n / 1000))} ribu${sisa(1000)}`;
    return String(n);
  }

  const SINGKATAN = {
    KPK: 'ka pe ka', FPB: 'ef pe be', KCF: 'ka ce ef', SD: 'es de', HP: 'ha pe',
    kg: 'kilogram', km: 'kilometer', dst: 'dan seterusnya'
  };

  function ucapkan(teks) {
    return teks
      .replace(/[\p{Extended_Pictographic}️✓✗]/gu, ' ')
      .replace(/\([^\p{L}\p{N}]+\)/gu, ' ') // simbol dalam kurung, mis. "Persen (%)"
      .replace(/\bdst\./g, 'dst')
      .replace(/\b(KPK|FPB|KCF|SD|HP|kg|km|dst)\b/g, (s) => SINGKATAN[s])
      .replace(/\bke-(\d+)/g, (_, a) => `ke${terbilang(Number(a))}`)
      .replace(/&/g, ' dan ')
      .replace(/⁄/g, '/')
      // Garis miring: pecahan (3/4, a/b, (2 + 3)/7) dibaca "per", selain itu "atau".
      .replace(/([\d?)]|\b[a-d])\s*\/\s*(?=[\d?(]|[a-d]\b)/g, '$1 per ')
      .replace(/\//g, ' atau ')
      .replace(/=\s*\?/g, ' sama dengan berapa?')
      .replace(/\?(?=\s*per\b)/g, 'berapa')
      .replace(/−|\s-\s/g, ' dikurangi ')
      .replace(/\+/g, ' ditambah ')
      .replace(/×/g, ' dikali ')
      .replace(/÷/g, ' dibagi ')
      .replace(/≥/g, ' lebih dari atau sama dengan ')
      .replace(/=/g, ' sama dengan ')
      .replace(/</g, ' lebih kecil dari ')
      .replace(/>/g, ' lebih besar dari ')
      .replace(/%/g, ' persen ')
      .replace(/\d{1,3}(?:\.\d{3})+/g, (a) => a.replace(/\./g, ''))
      .replace(/(\d+),(\d+)/g, (_, a, b) => `${terbilang(Number(a))} koma ${[...b].map((x) => SATUAN[x]).join(' ')}`)
      .replace(/\d+/g, (a) => ` ${terbilang(Number(a))} `)
      .replace(/[→•—–;:()]/g, ', ')
      .replace(/["“”]/g, ' ')
      .replace(/\.{2,}/g, ' ')
      .toLowerCase() // huruf besar semua (mis. "ATAS") bisa dieja satu-satu
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.!?])/g, '$1')
      .replace(/,(?:\s*,)+/g, ',')
      .replace(/,\s*(?=[.!?])/g, '')
      .replace(/([.!?])\s*,/g, '$1')
      .replace(/^[\s,]+|[\s,]+$/g, '')
      .trim();
  }

  // Gambar, tombol biasa, dan hiasan tidak dibacakan; pilihan jawaban dibacakan.
  const LEWATI = '[aria-hidden="true"], i[class*="fa-"], svg, input, video, .banding, .balok, .senilai-bars, .anatomy-formula, '
    + '.tanda-sym, .sb-num, .langkah-jejak, .kelipatan, button:not(.btn-option):not(.btn-challenge)';
  const BARIS = /^(DIV|P|H[1-6]|LI|TR|SMALL)$/;

  // Elemen di layar → potongan kalimat: [{ teks, pilihan (tombol jawaban, atau null) }]
  function potongan(elemen) {
    const hasil = [];
    let teks = '';
    let pilihan = null;

    function tutup() {
      // Kalimat pendek: suara dari internet sering terputus kalau teksnya panjang.
      (ucapkan(teks).match(/[^.!?]+[.!?]*/g) || []).forEach((k) => {
        if (/[a-z]/.test(k)) hasil.push({ teks: k.trim(), pilihan });
      });
      teks = '';
    }

    function baca(simpul) {
      if (simpul.nodeType === Node.TEXT_NODE) {
        teks += simpul.nodeValue;
        return;
      }
      if (simpul.nodeType !== Node.ELEMENT_NODE) return;
      if (simpul.tagName === 'BR') {
        tutup();
        return;
      }
      if (simpul.matches(LEWATI) || !simpul.getClientRects().length) return;
      if (simpul.matches('.pec')) {
        teks += ` ${simpul.getAttribute('aria-label')} `;
        return;
      }
      const opsi = simpul.matches('.btn-option, .btn-challenge');
      const baris = opsi || BARIS.test(simpul.tagName);
      if (baris) tutup();
      if (opsi) {
        pilihan = simpul;
        teks = 'Pilihan ';
      }
      if (simpul.matches('.opt-letter')) teks += `${simpul.textContent}, `;
      else {
        // Angka di kotak yang bersebelahan jangan menyatu, mis. 2 dan 3/4 menjadi 23/4.
        const sela = /^(SPAN|SUP|SUB)$/.test(simpul.tagName) ? ' ' : '';
        teks += sela;
        simpul.childNodes.forEach(baca);
        teks += sela;
      }
      if (simpul.tagName === 'TD' || simpul.tagName === 'TH') teks += ', ';
      if (baris) tutup();
      if (opsi) pilihan = null;
    }

    elemen.forEach((e) => {
      baca(e);
      tutup();
    });
    return hasil;
  }

  // =============================================================
  // 2. PEMBACA
  // =============================================================
  const mesin = window.speechSynthesis;
  const TUNGGU_SUARA = 6000; // ms, batas menunggu suara mulai terdengar
  let tombolAktif = null;
  let nomor = 0;      // nomor bacaan; naik setiap kali mulai atau berhenti
  let penjaga = null;
  let ucapan = null;  // disimpan supaya tidak dibuang browser sebelum selesai

  function cariSuara() {
    const semua = mesin.getVoices();
    const kode = (s) => s.lang.toLowerCase().split(/[-_]/)[0];
    const cocok = [...semua.filter((s) => ['id', 'in'].includes(kode(s))), ...semua.filter((s) => kode(s) === 'ms')];
    const diHp = cocok.filter((s) => s.localService);
    return { kosong: !semua.length, cocok, suara: diHp[0] || (navigator.onLine ? cocok[0] : null) };
  }

  // Daftar suara di Chrome baru terisi sesaat setelah halaman dibuka.
  function tungguSuara() {
    return new Promise((selesai) => {
      if (mesin.getVoices().length) {
        selesai();
        return;
      }
      mesin.addEventListener('voiceschanged', selesai, { once: true });
      setTimeout(selesai, 1000);
    });
  }

  function tandai(pilihan) {
    document.querySelectorAll('.sedang-dibaca').forEach((e) => e.classList.remove('sedang-dibaca'));
    if (pilihan) pilihan.classList.add('sedang-dibaca');
  }

  function berhenti() {
    if (!tombolAktif) return;
    nomor++;
    clearTimeout(penjaga);
    mesin.cancel();
    tandai(null);
    tombolAktif.classList.remove('membaca');
    tombolAktif.setAttribute('aria-label', 'Dengarkan');
    tombolAktif = null;
    aturKerasMusik();
  }

  function gagal(pesan) {
    berhenti();
    tampilkanPesan(pesan);
  }

  async function mulaiBaca(tombol, elemen) {
    if (!mesin || !window.SpeechSynthesisUtterance) {
      tampilkanPesan('HP ini belum bisa membacakan tulisan. Coba buka lewat Chrome, ya.');
      return;
    }
    berhenti();
    const isi = potongan(elemen);
    if (!isi.length) return;

    const ini = ++nomor;
    tombolAktif = tombol;
    tombol.classList.add('membaca');
    tombol.setAttribute('aria-label', 'Berhenti membacakan');
    aturKerasMusik();

    await tungguSuara();
    if (ini !== nomor) return;
    const { kosong, cocok, suara } = cariSuara();
    if (!suara && cocok.length) {
      gagal('Suara ini perlu internet. Coba lagi saat ada internet, ya.');
      return;
    }
    if (!suara && !kosong) {
      gagal('Suara bahasa Indonesia belum ada di HP ini. Minta bantuan gurumu, ya.');
      return;
    }

    const macet = () => {
      if (ini === nomor) gagal('Suaranya belum bisa diputar. Coba lagi, ya.');
    };
    const lanjut = (i) => {
      if (ini !== nomor) return;
      if (i >= isi.length) {
        berhenti();
        return;
      }
      ucapan = new SpeechSynthesisUtterance(isi[i].teks);
      ucapan.lang = 'id-ID';
      if (suara) ucapan.voice = suara;
      ucapan.rate = 0.9;
      penjaga = setTimeout(macet, TUNGGU_SUARA);
      ucapan.onstart = () => {
        if (ini !== nomor) return;
        // Kalau tanda selesai tidak pernah datang, jangan menggantung.
        clearTimeout(penjaga);
        penjaga = setTimeout(macet, 8000 + isi[i].teks.length * 200);
        tandai(isi[i].pilihan);
      };
      ucapan.onend = () => {
        if (ini !== nomor) return;
        clearTimeout(penjaga);
        lanjut(i + 1);
      };
      ucapan.onerror = macet;
      mesin.speak(ucapan);
    };
    // Di Android, speak() tepat setelah cancel() kadang diabaikan.
    setTimeout(() => lanjut(0), 60);
  }

  function tampilkanPesan(teks) {
    const kotak = document.getElementById('suaraPesan');
    kotak.textContent = teks;
    kotak.classList.remove('hidden');
    clearTimeout(tampilkanPesan.jeda);
    tampilkanPesan.jeda = setTimeout(() => kotak.classList.add('hidden'), 5000);
  }

  // ── Tombol 🔊 di Materi ──
  // [tempat tombol dipasang, kotak yang dibacakan]
  const BAGIAN_MATERI = [
    ['.gr-header', '.golden-rule-box'],
    ['.fraction-anatomy-card > h4', '.fraction-anatomy-card'],
    ['.reading-card > h4', '.reading-card'],
    ['.real-life-section > h4', '.real-life-section'],
    ['.trivia-box strong', '.trivia-box'],
    ['.jenis-badge', '.jenis-card'],
    ['.konversi-section > h4', '.konversi-section'],
    ['.senilai-visual-box > h4', '.senilai-visual-box'],
    ['.rc-header', '.rule-card'],
    ['.sederhana-box > h4', '.sederhana-box'],
    ['.quiz-challenge-box > h4', '.quiz-challenge-box'],
    ['.crocodile-box strong', '.crocodile-box'],
    ['.method-badge', '.method-card'],
    ['.sorting-fractions-card > h4', '.sorting-fractions-card'],
    ['.ops-header', '.ops-card'],
    ['.ops-adv-header', '.ops-adv-card'],
    ['.story-badge', '.story-card']
  ];
  const sasaranMateri = new WeakMap(); // tombol → elemen yang dibacakan

  function pasangTombolMateri() {
    const pasang = (tempat, elemen) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-dengar kecil';
      tempat.appendChild(b);
      sasaranMateri.set(b, elemen);
    };
    document.querySelectorAll('.materi-panel:not(#panelMateriVideo)').forEach((panel) => {
      const judul = panel.querySelector('h3');
      pasang(judul, [judul, judul.nextElementSibling, ...panel.querySelectorAll('.tanda-mnemonic-grid')]);
      BAGIAN_MATERI.forEach(([tempat, kotak]) => panel.querySelectorAll(tempat).forEach((t) => {
        pasang(t, [t.closest(kotak)]);
      }));
    });
    const lab = document.querySelector('.simulator-card');
    pasang(lab.querySelector('.sim-title'), [lab.querySelector('#simBadgeReadText'), lab.querySelector('.sim-tip')]);
  }

  // =============================================================
  // 3. MUSIK LATAR
  // =============================================================
  const KERAS = 0.16;       // volume musik
  const KERAS_BACA = 0.03;  // volume saat tulisan dibacakan
  const KETUK = 0.6;        // detik per ketukan (100 ketukan per menit)
  const BIRAMA = 16;

  // Nada MIDI. Akor per birama: [bas, ...isi]. Melodi: [birama, ketukan, nada, panjang dalam ketukan].
  const AKOR = [
    [48, 64, 67, 72], [45, 64, 69, 72], [41, 65, 69, 72], [43, 62, 67, 71],
    [48, 64, 67, 72], [45, 64, 69, 72], [41, 65, 69, 72], [43, 62, 67, 71],
    [41, 65, 69, 72], [43, 62, 67, 71], [40, 64, 67, 71], [45, 64, 69, 72],
    [41, 65, 69, 72], [43, 62, 67, 71], [48, 64, 67, 72], [48, 64, 67, 72]
  ];
  const MELODI = [
    [0, 0, 76, 1], [0, 1, 79, 1], [0, 2, 76, 2], [1, 0, 72, 1], [1, 1, 76, 1], [1, 2, 74, 2],
    [2, 0, 72, 1], [2, 1, 74, 1], [2, 2, 76, 1], [2, 3, 72, 1], [3, 0, 74, 3],
    [4, 0, 76, 1], [4, 1, 79, 1], [4, 2, 81, 2], [5, 0, 79, 1], [5, 1, 76, 1], [5, 2, 72, 2],
    [6, 0, 74, 1], [6, 1, 72, 1], [6, 2, 69, 1], [6, 3, 72, 1], [7, 0, 74, 3],
    [8, 0, 81, 1.5], [8, 1.5, 79, 0.5], [8, 2, 77, 2], [9, 0, 79, 1.5], [9, 1.5, 77, 0.5], [9, 2, 74, 2],
    [10, 0, 76, 1], [10, 1, 79, 1], [10, 2, 76, 2], [11, 0, 72, 1], [11, 1, 74, 1], [11, 2, 76, 2],
    [12, 0, 77, 1], [12, 1, 76, 1], [12, 2, 74, 1], [12, 3, 72, 1], [13, 0, 74, 1], [13, 1, 71, 1], [13, 2, 74, 2],
    [14, 0, 72, 3], [15, 2, 67, 1], [15, 3, 72, 1]
  ];

  const KonteksAudio = window.AudioContext || window.webkitAudioContext;
  const KonteksRekam = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let konteks = null;
  let pengatur = null;    // pengatur volume; ada setelah lagu siap
  let menyiapkan = false;
  let videoMain = false;

  // Lagu direkam sekali ke memori lalu diulang, supaya ringan untuk HP murah.
  async function rekamLagu() {
    const laju = 22050;
    const panjang = Math.round(BIRAMA * 4 * KETUK * laju);
    const ekor = 2 * laju; // sisa gema nada terakhir
    const rekam = new KonteksRekam(1, panjang + ekor, laju);

    const nada = (midi, mulai, lama, keras, jenis) => {
      const osc = rekam.createOscillator();
      const vol = rekam.createGain();
      osc.type = jenis;
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      vol.gain.setValueAtTime(0.0001, mulai);
      vol.gain.exponentialRampToValueAtTime(keras, mulai + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, mulai + lama);
      osc.connect(vol);
      vol.connect(rekam.destination);
      osc.start(mulai);
      osc.stop(mulai + lama);
    };

    AKOR.forEach(([bas, ...isi], b) => {
      const awal = b * 4 * KETUK;
      nada(bas, awal, 3 * KETUK, 0.3, 'triangle');
      nada(bas + 12, awal + 2 * KETUK, 1.8 * KETUK, 0.12, 'triangle');
      [0, 1, 2, 1, 0, 1, 2, 1].forEach((i, n) => nada(isi[i], awal + n * 0.5 * KETUK, 0.9 * KETUK, 0.07, 'sine'));
    });
    MELODI.forEach(([b, k, midi, lama]) => {
      const awal = (b * 4 + k) * KETUK;
      nada(midi, awal, Math.min(lama * KETUK + 0.5, 1.9), 0.28, 'sine');
      nada(midi + 12, awal, 0.35, 0.06, 'sine'); // kilau seperti kotak musik
    });

    const data = (await rekam.startRendering()).getChannelData(0);
    const lagu = konteks.createBuffer(1, panjang, laju);
    const isi = lagu.getChannelData(0);
    isi.set(data.subarray(0, panjang));
    // Gema di akhir ditumpuk ke awal, supaya sambungannya tidak terdengar.
    for (let i = 0; i < ekor; i++) isi[i] += data[panjang + i];
    return lagu;
  }

  const musikBoleh = () => atur.musik && !document.hidden && !videoMain;

  function aturKerasMusik() {
    if (!pengatur) return;
    pengatur.gain.setTargetAtTime(tombolAktif ? KERAS_BACA : KERAS, konteks.currentTime, 0.15);
  }

  async function perbaruiMusik() {
    if (!KonteksAudio || !KonteksRekam || menyiapkan) return;
    try {
      if (!pengatur) {
        if (!musikBoleh()) return;
        menyiapkan = true;
        konteks = konteks || new KonteksAudio();
        const sumber = konteks.createBufferSource();
        sumber.buffer = await rekamLagu();
        sumber.loop = true;
        pengatur = konteks.createGain();
        pengatur.gain.value = 0;
        sumber.connect(pengatur);
        pengatur.connect(konteks.destination);
        sumber.start();
        aturKerasMusik();
        menyiapkan = false;
      }
      if (musikBoleh()) await konteks.resume();
      else await konteks.suspend();
    } catch (e) {
      menyiapkan = false; // tanpa musik, aplikasi tetap jalan
    }
  }

  // =============================================================
  // 4. PANEL SUARA DAN PEMASANGAN
  // =============================================================
  const TOMBOL_PANEL = '#btnToggleSound, #btnMenuAudioToggle, #btnHubSoundToggle';
  const panel = () => document.getElementById('suaraPanel');

  function tampilkanAtur() {
    document.querySelectorAll('[data-suara]').forEach((b) => {
      const hidup = atur[b.dataset.suara];
      b.setAttribute('aria-checked', String(hidup));
      b.querySelector('.saklar-teks').textContent = hidup ? 'Hidup' : 'Mati';
    });
    const senyap = !atur.musik && !atur.efek;
    document.querySelectorAll(TOMBOL_PANEL).forEach((b) => {
      b.classList.toggle('muted', senyap);
      b.querySelector('i').className = `fa-solid ${senyap ? 'fa-volume-xmark' : 'fa-volume-high'}`;
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    pasangTombolMateri();
    document.querySelectorAll('.btn-dengar').forEach((b) => b.setAttribute('aria-label', 'Dengarkan'));
    tampilkanAtur();

    document.querySelectorAll(TOMBOL_PANEL).forEach((b) => b.addEventListener('click', () => panel().classList.toggle('hidden')));
    document.getElementById('btnTutupSuara').addEventListener('click', () => panel().classList.add('hidden'));
    document.querySelectorAll('[data-suara]').forEach((b) => b.addEventListener('click', () => {
      atur[b.dataset.suara] = !atur[b.dataset.suara];
      try {
        localStorage.setItem(KEY, JSON.stringify(atur));
      } catch (e) { /* berlaku sampai aplikasi ditutup */ }
      tampilkanAtur();
      perbaruiMusik();
      window.dispatchEvent(new Event('pecahan:suara'));
    }));
  });

  // Satu pendengar untuk semua tombol 🔊, termasuk yang dibuat belakangan.
  document.addEventListener('click', (e) => {
    const diPanel = e.target.closest(`#suaraPanel, ${TOMBOL_PANEL}`);
    if (!diPanel) panel().classList.add('hidden');
    const tombol = e.target.closest('.btn-dengar');
    if (tombol) {
      if (tombol === tombolAktif) berhenti();
      else mulaiBaca(tombol, sasaranMateri.get(tombol) || [...document.querySelectorAll(tombol.dataset.baca)]);
    } else if (!diPanel && e.target.closest('button, a') && !e.target.closest('.btn-huruf')) {
      berhenti(); // siswa sudah menjawab atau pindah
    }
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') panel().classList.add('hidden');
  });

  // Browser baru mengizinkan musik setelah layar disentuh.
  ['click', 'keydown'].forEach((n) => document.addEventListener(n, () => {
    if (!konteks || konteks.state !== 'running') perbaruiMusik();
  }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) berhenti();
    if (konteks) perbaruiMusik();
  });
  window.addEventListener('pagehide', berhenti);
  // Musik berhenti selama video diputar.
  ['play', 'pause', 'ended'].forEach((n) => document.addEventListener(n, (e) => {
    if (e.target.tagName !== 'VIDEO') return;
    videoMain = n === 'play';
    if (videoMain) berhenti();
    if (konteks) perbaruiMusik();
  }, true));

  window.PecahanSuara = {
    berhenti,
    ucapkan,
    potongan,
    efekHidup: () => atur.efek,
    // Nomor bacaan yang sedang berjalan, atau 0.
    bacaan: () => (tombolAktif ? nomor : 0)
  };
})();
