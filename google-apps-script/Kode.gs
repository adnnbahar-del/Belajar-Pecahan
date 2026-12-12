/**
 * Penerima nilai "Belajar Pecahan" untuk Google Sheets guru.
 *
 * CARA MEMASANG (sekali saja):
 * 1. Buat Google Sheets baru, lalu buka menu Ekstensi > Apps Script.
 * 2. Hapus isi editor, tempel seluruh isi berkas ini, lalu simpan.
 * 3. Buka Setelan Project > Properti Skrip > Tambahkan properti skrip.
 *    Nama: KUNCI_GURU   Nilai: kata rahasia yang panjang (minimal 12 huruf/angka).
 *    Jangan menulis kunci itu di berkas mana pun di GitHub.
 * 4. Klik Deploy > Deployment baru > Aplikasi web.
 *    Jalankan sebagai: Saya.   Yang memiliki akses: Siapa saja.
 * 5. Salin URL yang berakhiran /exec ke config.js di proyek Belajar Pecahan.
 *
 * Setelah mengganti isi berkas ini: Deploy > Kelola deployment > Edit > Versi baru.
 *
 * Siapa saja yang tahu URL bisa MENGIRIM nilai, tetapi MEMBACA nilai butuh kunci guru.
 */
const NAMA_SHEET = 'Rekap Nilai';
const KOLOM = [
  'id', 'absen', 'nama', 'percobaanKe', 'tanggal', 'nilai', 'correct', 'total', 'durasiTotal', 'jawaban', 'diterima'
];
const MAKS_PER_KIRIM = 50;

function doPost(e) {
  try {
    const isi = JSON.parse(e.postData.contents);
    if (isi.aksi === 'kirim') return balas(simpanNilai(isi.nilai));
    if (isi.aksi === 'baca') return balas(bacaNilai(isi.kunci));
    if (isi.aksi === 'pengaturan') return balas(pengaturanSiswa());
    if (isi.aksi === 'simpanPengaturan') return balas(simpanPengaturan(isi.kunci, isi.pengaturan));
    return balas({ ok: false, pesan: 'aksi tidak dikenal' });
  } catch (err) {
    return balas({ ok: false, pesan: 'permintaan tidak valid' });
  }
}

function simpanNilai(daftar) {
  if (!Array.isArray(daftar) || daftar.length > MAKS_PER_KIRIM) {
    return { ok: false, pesan: 'data tidak valid' };
  }
  const kunciTulis = LockService.getScriptLock();
  kunciTulis.waitLock(20000);
  try {
    const sheet = ambilSheet();
    const jumlah = sheet.getLastRow() - 1;
    const sudahAda = new Set(
      jumlah > 0 ? sheet.getRange(2, 1, jumlah, 1).getDisplayValues().map((b) => b[0]) : []
    );
    const diterima = [];
    const baris = [];
    daftar.forEach((r) => {
      const id = teks(r.id, 40);
      if (!id) return;
      diterima.push(id);
      if (sudahAda.has(id)) return; // kiriman ulang tidak dicatat dua kali
      sudahAda.add(id);
      baris.push([
        id, angka(r.absen, 99), teks(r.nama, 60), angka(r.percobaanKe, 999), teks(r.tanggal, 20),
        angka(r.nilai, 100), angka(r.correct, 100), angka(r.total, 100),
        r.durasiTotal === null || r.durasiTotal === undefined ? '' : angka(r.durasiTotal, 99999),
        JSON.stringify(rapikanJawaban(r.jawaban)), new Date().toISOString()
      ].map(String));
    });
    if (baris.length > 0) {
      // Format teks (@) supaya id dan waktu tidak diubah otomatis oleh Sheets.
      sheet.getRange(sheet.getLastRow() + 1, 1, baris.length, KOLOM.length)
        .setNumberFormat('@').setValues(baris);
      SpreadsheetApp.flush();
    }
    return { ok: true, diterima: diterima };
  } finally {
    kunciTulis.releaseLock();
  }
}

function rapikanJawaban(jawaban) {
  return (Array.isArray(jawaban) ? jawaban : []).slice(0, 50).map((j) => {
    const rapi = {
      soalId: teks(j.soalId, 10),
      tujuan: teks(j.tujuan, 5),
      jawabanSiswa: teks(j.jawabanSiswa, 80),
      kunci: teks(j.kunci, 80),
      benar: j.benar === true,
      detik: angka(j.detik, 99999)
    };
    if (j.kunciAlasan) { // soal dua tingkat ("Mengapa?")
      rapi.alasanSiswa = teks(j.alasanSiswa, 80);
      rapi.kunciAlasan = teks(j.kunciAlasan, 80);
    }
    return rapi;
  });
}

function kunciBenar(kunci) {
  const tersimpan = PropertiesService.getScriptProperties().getProperty('KUNCI_GURU');
  return !!tersimpan && kunci === tersimpan;
}

function bacaNilai(kunci) {
  if (!kunciBenar(kunci)) return { ok: false, pesan: 'kunci salah' };
  const sheet = ambilSheet();
  const jumlah = sheet.getLastRow() - 1;
  const baris = jumlah > 0 ? sheet.getRange(2, 1, jumlah, KOLOM.length).getDisplayValues() : [];
  const nilai = baris.filter((b) => b[0]).map((b) => {
    const r = {};
    KOLOM.forEach((k, i) => { r[k] = b[i]; });
    try { r.jawaban = JSON.parse(r.jawaban); } catch (err) { r.jawaban = []; }
    return r;
  });
  return { ok: true, nilai: nilai, pengaturan: bacaPengaturan() };
}

function bacaPengaturan() {
  const p = PropertiesService.getScriptProperties().getProperty('PENGATURAN');
  return p ? JSON.parse(p) : null;
}

// Tanpa kunci: hanya waktu dan nomor absen, tanpa nama siswa.
function pengaturanSiswa() {
  const p = bacaPengaturan();
  return { ok: true, pengaturan: p && { waktu: p.waktu, absen: p.daftar.map((s) => s.absen) } };
}

function simpanPengaturan(kunci, p) {
  if (!kunciBenar(kunci)) return { ok: false, pesan: 'kunci salah' };
  const daftar = (p && Array.isArray(p.daftar) ? p.daftar : []).slice(0, 99)
    .map((s) => ({ absen: angka(s.absen, 99), nama: teks(s.nama, 60) })).filter((s) => s.absen > 0);
  if ([30, 45, 60, 0].indexOf(p && p.waktu) < 0 || daftar.length === 0) return { ok: false, pesan: 'data tidak valid' };
  PropertiesService.getScriptProperties()
    .setProperty('PENGATURAN', JSON.stringify({ waktu: p.waktu, daftar: daftar }));
  return { ok: true };
}

function ambilSheet() {
  const buku = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = buku.getSheetByName(NAMA_SHEET);
  if (!sheet) {
    sheet = buku.insertSheet(NAMA_SHEET);
    sheet.appendRow(KOLOM);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Buang tanda HTML dan awalan rumus (=, +, -, @) agar isi kiriman tidak bisa dijalankan.
function teks(v, maks) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/[<>"&`]/g, '').replace(/^[\s=+\-@]+/, '').slice(0, maks);
}

function angka(v, maks) {
  return Math.min(maks, Math.max(0, Math.round(Number(v)) || 0));
}

function balas(isi) {
  return ContentService.createTextOutput(JSON.stringify(isi)).setMimeType(ContentService.MimeType.JSON);
}
