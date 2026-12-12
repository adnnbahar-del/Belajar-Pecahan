/**
 * Data "Belajar Pecahan": nilai kuis per soal, catatan guru, daftar kelas, dan pengaturan kuis.
 * Sumbernya Firestore; awan.js mengisi lewat aturNilai() dan terapkanPengaturan().
 * Dimuat sebelum pwa.js dan script.js (window.PecahanData).
 *
 * Satu percobaan kuis di aplikasi:
 * { id, absen, nama, percobaanKe, waktu (milidetik), tanggal, nilai, correct, total, durasiTotal, catatan, tanggalAsli,
 *   jawaban: [ { soalId, tujuan, jawabanSiswa, kunci, benar, detik } ] }
 * - Siswa dikenali dari nomor absen, bukan dari nama yang diketik.
 * - jawabanSiswa kosong ('') berarti waktu habis.
 * - Soal dua tingkat (dengan "Mengapa?") juga punya alasanSiswa dan kunciAlasan;
 *   benar = jawaban DAN alasan sama-sama benar.
 * - Nilai dari versi lama tidak punya rincian: jawaban = [] dan durasiTotal = null.
 */
(function () {
  'use strict';

  // Penyimpanan versi lama di perangkat: hanya dibaca, untuk riwayat siswa dan "Impor data lama".
  const KEY_NILAI = 'pecahan_seru_quiz_records_v1';
  const KEY_CATATAN = 'pecahan_seru_student_notes_v1';
  const KEY_PENGATURAN = 'pecahan_seru_pengaturan_v1';
  const KEY_SUDAH_IMPOR = 'pecahan_seru_impor_selesai_v1';

  const KKM = 70;
  const PILIHAN_WAKTU = [30, 45, 60, 0]; // 0 = tanpa batas
  const TUJUAN = {
    TP1: 'makna pembilang & penyebut',
    TP2: 'pecahan senilai',
    TP3: 'membandingkan & mengurutkan pecahan',
    TP4: 'menjumlahkan & mengurangkan pecahan berpenyebut berbeda'
  };

  // Data contoh dari versi lama; dibuang supaya tidak tercampur dengan nilai siswa asli.
  const CONTOH = {
    1: 'Ahmad Fauzi', 2: 'Citra Kirana', 3: 'Dinda Permata', 4: 'Gilang Ramadhan', 5: 'Rian Pratama'
  };
  const TANGGAL_CATATAN_CONTOH = ['2026-09-15 09:30', '2026-09-18 10:15', '2026-09-20 11:00', '2026-09-21 08:30'];

  // ── Alat bantu ──
  function baca(key, cadangan) {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      return data && typeof data === 'object' ? data : cadangan;
    } catch (e) {
      return cadangan;
    }
  }

  // Untuk data yang disimpan: buang karakter HTML dan batasi panjangnya.
  function teksAman(v, maks) {
    return String(v === undefined || v === null ? '' : v).replace(/[<>"&`]/g, '').trim().slice(0, maks);
  }

  // Untuk teks yang ditampilkan lewat innerHTML.
  function aman(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function angka(v) {
    return Number(v) || 0;
  }

  function teksWaktu(ms) {
    const d = new Date(ms);
    const dua = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())} ${dua(d.getHours())}:${dua(d.getMinutes())}`;
  }

  function sekarang() {
    return teksWaktu(Date.now());
  }

  // ── Nilai ──
  function normalkan(r) {
    const durasi = r.durasiTotal;
    const c = r.catatanGuru && typeof r.catatanGuru === 'object' ? r.catatanGuru : {};
    const tanggalAsli = teksAman(c.tanggalAsli, 20);
    const tanggal = tanggalAsli || teksAman(r.tanggal !== undefined ? r.tanggal : r.time, 20);
    const waktu = tanggal ? Date.parse(tanggal.replace(' ', 'T')) || 0 : angka(r.waktu);
    return {
      id: teksAman(r.id, 40),
      absen: angka(r.absen),
      nama: teksAman(r.nama, 60),
      percobaanKe: 1,
      waktu,
      tanggal: tanggal || teksWaktu(waktu),
      tanggalAsli,
      nilai: angka(r.nilai !== undefined ? r.nilai : r.score),
      correct: angka(r.correct !== undefined ? r.correct : r.benar),
      total: angka(r.total !== undefined ? r.total : angka(r.benar) + angka(r.salah)),
      durasiTotal: durasi === undefined || durasi === null || durasi === '' ? null : angka(durasi),
      jawaban: (Array.isArray(r.jawaban) ? r.jawaban : []).map((j) => ({
        soalId: teksAman(j.soalId, 10),
        tujuan: teksAman(j.tujuan, 5),
        jawabanSiswa: teksAman(j.jawabanSiswa, 80),
        kunci: teksAman(j.kunci, 80),
        benar: j.benar === true,
        detik: angka(j.detik),
        ...(j.kunciAlasan ? { alasanSiswa: teksAman(j.alasanSiswa, 80), kunciAlasan: teksAman(j.kunciAlasan, 80) } : {})
      })),
      catatan: c.teks ? {
        tag: teksAman(c.tag, 30), note: teksAman(c.teks, 600), otomatis: c.otomatis === true, date: teksAman(c.tanggal, 20)
      } : null
    };
  }

  function urutWaktu(a, b) {
    return a.waktu - b.waktu || a.id.localeCompare(b.id);
  }

  let daftarNilai = [];

  function bacaNilai() {
    return [...daftarNilai];
  }

  // percobaanKe selalu dihitung ulang: nilai dari HP lain bisa datang belakangan.
  function aturNilai(daftar, denganLama) {
    const jumlah = {};
    const urut = [...daftar, ...(denganLama ? nilaiLama() : [])].sort(urutWaktu);
    urut.forEach((r) => {
      jumlah[r.absen] = (jumlah[r.absen] || 0) + 1;
      r.percobaanKe = jumlah[r.absen];
    });
    daftarNilai = urut.reverse(); // terbaru di atas
  }

  function percobaanAbsen(absen) {
    return bacaNilai().filter((r) => r.absen === Number(absen)).sort(urutWaktu);
  }

  function namaMirip(a, b) {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x.includes(y) || y.includes(x);
  }

  // Satu baris per siswa; percobaan pertama menjadi nilai utama.
  function perSiswa() {
    const kelompok = new Map();
    bacaNilai().sort(urutWaktu).forEach((r) => {
      if (!kelompok.has(r.absen)) kelompok.set(r.absen, []);
      kelompok.get(r.absen).push(r);
    });
    return [...kelompok.entries()].sort((a, b) => a[0] - b[0]).map(([absen, percobaan]) => {
      const nama = namaSiswa(absen) || percobaan[0].nama;
      return {
        absen,
        nama,
        utama: percobaan[0],
        lainnya: percobaan.slice(1),
        // Kemungkinan salah ketik nomor absen.
        namaLain: [...new Set(percobaan.map((p) => p.nama).filter((n) => n && !namaMirip(n, nama)))]
      };
    });
  }

  // ── Analisis (percobaan pertama setiap siswa) ──
  function persen(benar, jumlah) {
    return jumlah ? Math.round((benar / jumlah) * 100) : null;
  }

  function denganHuruf(q, teks) {
    const i = q.options.findIndex((o) => teksAman(o, 80) === teks);
    return i >= 0 ? `${'ABCD'[i]}. ${teks}` : teks;
  }

  // Pilihan salah yang paling sering dipilih.
  function palingSering(daftar) {
    const hitung = {};
    daftar.forEach((t) => { hitung[t] = (hitung[t] || 0) + 1; });
    const jumlah = Math.max(0, ...Object.values(hitung));
    return { jumlah, teks: Object.keys(hitung).filter((k) => hitung[k] === jumlah) };
  }

  function analisisSoal(bank) {
    // Nilai versi lama tanpa rincian dilewati; dipakai percobaan paling awal yang punya rincian.
    const percobaan = perSiswa()
      .map((s) => [s.utama, ...s.lainnya].find((p) => p.jawaban.length > 0))
      .filter(Boolean);
    const semua = percobaan.flatMap((p) => p.jawaban);

    const soal = bank.map((q, i) => {
      const jawaban = semua.filter((j) => j.soalId === q.soalId);
      const benar = jawaban.filter((j) => j.benar).length;
      const pengecoh = palingSering(jawaban.filter((j) => j.jawabanSiswa && j.jawabanSiswa !== j.kunci).map((j) => j.jawabanSiswa));
      // Soal dua tingkat: jawabannya benar, tetapi alasannya keliru.
      const salahAlasan = jawaban.filter((j) => j.jawabanSiswa === j.kunci && j.alasanSiswa && j.alasanSiswa !== j.kunciAlasan);
      return {
        nomor: i + 1,
        pertanyaan: q.question,
        tujuan: q.tujuan,
        jumlah: jawaban.length,
        benar,
        persen: persen(benar, jawaban.length),
        waktuHabis: jawaban.filter((j) => !j.jawabanSiswa || (j.kunciAlasan && !j.alasanSiswa)).length,
        pengecoh: pengecoh.teks.map((t) => denganHuruf(q, t)),
        jumlahPengecoh: pengecoh.jumlah,
        salahAlasan: salahAlasan.length,
        alasanKeliru: palingSering(salahAlasan.map((j) => j.alasanSiswa)).teks
      };
    });

    const tujuan = Object.keys(TUJUAN).map((kode) => {
      const milik = soal.filter((s) => s.tujuan === kode);
      const jumlah = milik.reduce((n, s) => n + s.jumlah, 0);
      const benar = milik.reduce((n, s) => n + s.benar, 0);
      return { kode, nama: TUJUAN[kode], jumlahSoal: milik.length, jumlah, benar, persen: persen(benar, jumlah) };
    });

    return { jumlahSiswa: percobaan.length, soal, tujuan };
  }

  // ── Catatan guru: { [absen]: { absen, nama, tag, note, otomatis, date } } ──
  function bacaCatatan() {
    const semua = {};
    bacaNilai().forEach((r) => {
      if (!r.catatan) return;
      const ada = semua[r.absen];
      if (!ada || r.catatan.date > ada.date) semua[r.absen] = { absen: r.absen, nama: r.nama, ...r.catatan };
    });
    return semua;
  }

  function templatCatatan(r) {
    if (r.nilai >= 90) return { tag: 'Sangat Baik', note: 'Sangat baik. Lanjutkan ke level pengayaan.' };
    if (r.nilai >= KKM) return { tag: 'Tuntas', note: 'Tuntas. Pertahankan.' };

    const salah = {};
    r.jawaban.filter((j) => !j.benar).forEach((j) => { salah[j.tujuan] = (salah[j.tujuan] || 0) + 1; });
    const terbanyak = Math.max(0, ...Object.values(salah));
    const lemah = Object.keys(TUJUAN).filter((t) => terbanyak > 0 && salah[t] === terbanyak).map((t) => TUJUAN[t]);
    return {
      tag: 'Perlu Bimbingan',
      note: lemah.length
        ? `Perlu remedial pada: ${lemah.join('; ')}.`
        : 'Perlu remedial. (Jawaban per soal belum tercatat.)'
    };
  }

  // Catatan yang ditulis sendiri oleh guru tidak ditimpa.
  function susunCatatanOtomatis() {
    const catatan = bacaCatatan();
    const daftar = [];
    let dilewati = 0;
    perSiswa().forEach((s) => {
      const lama = catatan[s.absen];
      if (lama && !lama.otomatis) { dilewati++; return; }
      const t = templatCatatan(s.utama);
      daftar.push({ absen: s.absen, tag: t.tag, teks: t.note, otomatis: true });
    });
    return { daftar, dilewati };
  }

  // ── Pengaturan & daftar kelas (dokumen kelas/{kelasId}) ──
  let pengaturan = {
    waktu: 60,
    daftar: Array.from({ length: 10 }, (_, i) => ({ absen: i + 1, nama: '' }))
  };

  function bacaPengaturan() {
    return { waktu: pengaturan.waktu, daftar: pengaturan.daftar.map((s) => ({ ...s })) };
  }

  function rapikanPengaturan(waktu, daftar) {
    return {
      waktu: PILIHAN_WAKTU.includes(waktu) ? waktu : 60,
      daftar: (Array.isArray(daftar) ? daftar : [])
        .map((s) => ({ absen: angka(s.absen), nama: teksAman(s.nama, 60) }))
        .filter((s) => s.absen > 0)
        .sort((a, b) => a.absen - b.absen)
    };
  }

  function terapkanPengaturan({ waktuPerSoal, daftarSiswa }) {
    const baru = rapikanPengaturan(waktuPerSoal, daftarSiswa);
    if (!baru.daftar.length) baru.daftar = pengaturan.daftar;
    pengaturan = baru;
    window.dispatchEvent(new Event('pecahan:pengaturan'));
  }

  function namaSiswa(absen) {
    const s = bacaPengaturan().daftar.find((d) => d.absen === Number(absen));
    return s ? s.nama : '';
  }

  function absenTerdaftar(absen) {
    return bacaPengaturan().daftar.some((d) => d.absen === Number(absen));
  }

  // ── Tampilan & unduhan ──
  function teksDurasi(detik) {
    if (detik === null || detik === undefined) return '-';
    const m = Math.floor(detik / 60);
    return m ? `${m} mnt ${detik % 60} dtk` : `${detik} dtk`;
  }

  function buatCSV(bank) {
    const sel = (v) => {
      if (typeof v === 'number') return v;
      const s = String(v === null || v === undefined ? '' : v);
      // Awalan ' mencegah Excel menjalankan teks sebagai rumus.
      return `"${(/^[=+\-@]./.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const kolomSoal = bank.flatMap((q, i) => [
      `Soal ${i + 1} (${q.tujuan}) Jawaban`, ...(q.alasan ? [`Soal ${i + 1} Alasan`] : []), `Soal ${i + 1} Benar`
    ]);
    const baris = [[
      'No', 'Nomor Absen', 'Nama Siswa', 'Percobaan Ke', 'Nilai Kuis', 'Benar', 'Salah', 'Total Soal',
      'Waktu Pengerjaan', 'Durasi Menjawab (detik)', 'Status', 'Kategori Evaluasi', 'Catatan Guru', ...kolomSoal
    ]];
    const catatan = bacaCatatan();

    perSiswa().forEach((s) => [s.utama, ...s.lainnya].forEach((r) => {
      const c = catatan[s.absen];
      const perSoal = bank.flatMap((q) => {
        const j = r.jawaban.find((x) => x.soalId === q.soalId);
        if (!j) return q.alasan ? ['', '', ''] : ['', ''];
        const alasan = q.alasan ? [j.alasanSiswa || (j.jawabanSiswa ? '(waktu habis)' : '')] : [];
        // Huruf di depan (mis. "B. 5/7") juga mencegah Excel mengubah pecahan menjadi tanggal.
        return [j.jawabanSiswa ? denganHuruf(q, j.jawabanSiswa) : '(waktu habis)', ...alasan, j.benar ? 1 : 0];
      });
      baris.push([
        baris.length, s.absen, s.nama, r.percobaanKe, r.nilai, r.correct, r.total - r.correct, r.total,
        r.tanggal, r.durasiTotal, r.nilai >= KKM ? 'Tuntas' : 'Perlu Remedial',
        c ? c.tag : '-', c ? c.note : '-', ...perSoal
      ]);
    }));
    return baris.map((b) => b.map(sel).join(',')).join('\r\n');
  }

  // ── Data versi lama di perangkat ini ──
  function nilaiLama() {
    const data = baca(KEY_NILAI, []);
    return (Array.isArray(data) ? data : [])
      .filter((r) => r && r.role !== 'admin' && CONTOH[r.id] !== r.nama)
      .map((r) => normalkan({ ...r, catatanGuru: null }))
      .filter((r) => r.id && Number.isInteger(r.absen) && r.absen > 0);
  }

  function catatanLama() {
    return Object.values(baca(KEY_CATATAN, {}))
      .filter((c) => c && c.note && !(Object.values(CONTOH).includes(c.nama) && TANGGAL_CATATAN_CONTOH.includes(c.date)))
      .map((c) => ({
        absen: Number(c.absen), tag: teksAman(c.tag, 30), teks: teksAman(c.note, 600), otomatis: c.otomatis === true,
        tanggal: teksAman(c.date, 20)
      }));
  }

  function dataLama() {
    const p = baca(KEY_PENGATURAN, null);
    return {
      nilai: nilaiLama().sort(urutWaktu),
      catatan: catatanLama(),
      pengaturan: p && Array.isArray(p.daftar) && p.daftar.length ? rapikanPengaturan(p.waktu, p.daftar) : null
    };
  }

  function adaDataLama() {
    return !localStorage.getItem(KEY_SUDAH_IMPOR) && nilaiLama().length > 0;
  }

  function tandaiSudahImpor() {
    localStorage.setItem(KEY_SUDAH_IMPOR, sekarang());
  }

  window.PecahanData = {
    KKM, TUJUAN, aman, teksAman, normalkan, teksDurasi, sekarang,
    bacaNilai, aturNilai, percobaanAbsen, perSiswa,
    analisisSoal, buatCSV,
    bacaCatatan, templatCatatan, susunCatatanOtomatis,
    bacaPengaturan, terapkanPengaturan, namaSiswa, absenTerdaftar,
    dataLama, adaDataLama, tandaiSudahImpor
  };
})();
