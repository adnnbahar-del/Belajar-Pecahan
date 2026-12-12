/**
 * Data "Belajar Pecahan": nilai kuis per soal, catatan guru, daftar kelas, dan pengaturan kuis.
 * Semua disimpan di localStorage. Dimuat sebelum pwa.js dan script.js (window.PecahanData).
 *
 * Satu percobaan kuis:
 * { id, absen, nama, percobaanKe, tanggal, nilai, correct, total, durasiTotal, role, kirim,
 *   jawaban: [ { soalId, tujuan, jawabanSiswa, kunci, benar, detik } ] }
 * - Siswa dikenali dari nomor absen, bukan dari nama yang diketik.
 * - jawabanSiswa kosong ('') berarti waktu habis.
 * - Soal dua tingkat (dengan "Mengapa?") juga punya alasanSiswa dan kunciAlasan;
 *   benar = jawaban DAN alasan sama-sama benar.
 * - Nilai dari versi lama tidak punya rincian: jawaban = [] dan durasiTotal = null.
 */
(function () {
  'use strict';

  const KEY_NILAI = 'pecahan_seru_quiz_records_v1';
  const KEY_CATATAN = 'pecahan_seru_student_notes_v1';
  const KEY_PENGATURAN = 'pecahan_seru_pengaturan_v1';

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

  function tulis(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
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

  function sekarang() {
    const d = new Date();
    const dua = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())} ${dua(d.getHours())}:${dua(d.getMinutes())}`;
  }

  // ── Nilai ──
  function normalkan(r) {
    const durasi = r.durasiTotal;
    return {
      id: teksAman(r.id, 40),
      absen: angka(r.absen),
      nama: teksAman(r.nama, 60),
      percobaanKe: angka(r.percobaanKe) || 1,
      tanggal: teksAman(r.tanggal !== undefined ? r.tanggal : r.time, 20),
      nilai: angka(r.nilai !== undefined ? r.nilai : r.score),
      correct: angka(r.correct),
      total: angka(r.total),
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
      role: 'siswa',
      kirim: r.kirim === 'terkirim' ? 'terkirim' : 'belum terkirim'
    };
  }

  function urutWaktu(a, b) {
    return a.tanggal.localeCompare(b.tanggal) || a.id.localeCompare(b.id);
  }

  function bacaNilai() {
    const data = baca(KEY_NILAI, []);
    return Array.isArray(data) ? data : [];
  }

  // percobaanKe selalu dihitung ulang: nilai dari HP lain bisa datang belakangan.
  function tulisNilai(daftar) {
    const jumlah = {};
    const urut = [...daftar].sort(urutWaktu);
    urut.forEach((r) => {
      jumlah[r.absen] = (jumlah[r.absen] || 0) + 1;
      r.percobaanKe = jumlah[r.absen];
    });
    tulis(KEY_NILAI, urut.reverse()); // terbaru di atas
  }

  function tambahNilai(r) {
    tulisNilai([...bacaNilai(), normalkan(r)]);
  }

  function hapusSemuaNilai() {
    tulis(KEY_NILAI, []);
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

  // ── Catatan guru (kunci = nomor absen) ──
  function bacaCatatan() {
    return baca(KEY_CATATAN, {});
  }

  function simpanCatatan(absen, nama, tag, note, otomatis) {
    const semua = bacaCatatan();
    semua[absen] = {
      absen: Number(absen), nama, tag, note, otomatis: !!otomatis,
      date: sekarang(), teacher: 'Pak Adnan Bahar, S.Pd.'
    };
    tulis(KEY_CATATAN, semua);
  }

  function hapusCatatan(absen) {
    const semua = bacaCatatan();
    delete semua[absen];
    tulis(KEY_CATATAN, semua);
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
  function isiCatatanOtomatis() {
    const catatan = bacaCatatan();
    let diisi = 0;
    let dilewati = 0;
    perSiswa().forEach((s) => {
      const lama = catatan[s.absen];
      if (lama && lama.note && !lama.otomatis) { dilewati++; return; }
      const t = templatCatatan(s.utama);
      simpanCatatan(s.absen, s.nama, t.tag, t.note, true);
      diisi++;
    });
    return { diisi, dilewati };
  }

  // ── Pengaturan & daftar kelas ──
  function bacaPengaturan() {
    const p = baca(KEY_PENGATURAN, {});
    const daftar = Array.isArray(p.daftar) && p.daftar.length
      ? p.daftar
      : Array.from({ length: 10 }, (_, i) => ({ absen: i + 1, nama: '' }));
    return {
      waktu: PILIHAN_WAKTU.includes(p.waktu) ? p.waktu : 60,
      daftar,
      belumTerkirim: p.belumTerkirim === true
    };
  }

  function tulisPengaturan({ waktu, daftar, belumTerkirim }) {
    const rapi = daftar
      .map((s) => ({ absen: angka(s.absen), nama: teksAman(s.nama, 60) }))
      .filter((s) => s.absen > 0)
      .sort((a, b) => a.absen - b.absen);
    tulis(KEY_PENGATURAN, { waktu: Number(waktu), daftar: rapi, belumTerkirim: !!belumTerkirim });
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

  // ── Penyesuaian data dari versi lama (aman dijalankan berulang) ──
  function rapikanDataLama() {
    const lama = bacaNilai();
    const baru = lama.filter((r) => r && r.role !== 'admin' && CONTOH[r.id] !== r.nama).map(normalkan);
    if (JSON.stringify(lama) !== JSON.stringify(baru)) tulisNilai(baru);

    const catatanLama = bacaCatatan();
    if (Object.keys(catatanLama).some((k) => !/^\d+$/.test(k))) {
      const catatanBaru = {};
      Object.entries(catatanLama).forEach(([k, c]) => {
        if (/^\d+$/.test(k)) { catatanBaru[k] = c; return; }
        const contoh = Object.values(CONTOH).includes(c.nama) && TANGGAL_CATATAN_CONTOH.includes(c.date);
        if (!contoh && !catatanBaru[c.absen]) catatanBaru[c.absen] = { ...c, absen: Number(c.absen) };
      });
      tulis(KEY_CATATAN, catatanBaru);
    }
  }
  rapikanDataLama();

  window.PecahanData = {
    KKM, TUJUAN, aman, normalkan, teksDurasi, sekarang,
    bacaNilai, tulisNilai, tambahNilai, hapusSemuaNilai, percobaanAbsen, perSiswa,
    analisisSoal, buatCSV,
    bacaCatatan, simpanCatatan, hapusCatatan, templatCatatan, isiCatatanOtomatis,
    bacaPengaturan, tulisPengaturan, namaSiswa, absenTerdaftar
  };
})();
