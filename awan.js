/**
 * Login dan penyimpanan nilai di Firestore (window.PecahanAwan).
 * Dimuat setelah script.js. Memberi kabar lewat event "pecahan:awan" (status) dan "pecahan:nilai" (isi nilai).
 *
 * percobaan/{id}: { kelasId, absen, nama, uid, nilai, benar, salah, durasiTotal, jawaban, dibuat, catatanGuru }
 * catatanGuru (hanya ditulis guru): { tag, teks, otomatis, tanggal, tanggalAsli }
 *   tanggalAsli hanya ada pada nilai hasil "Impor data lama", karena "dibuat" selalu diisi waktu server.
 */
import { auth, db, authGuru, dbGuru, KELAS_ID, KELAS_NAMA } from './firebase.js';
import {
  onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut
} from './assets/firebase/firebase-auth.js';
import {
  addDoc, collection, deleteField, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch
} from './assets/firebase/firebase-firestore.js';

const Data = window.PecahanData;
const KEY_PERNAH_MASUK = 'pecahan_seru_pernah_masuk_v1';
const KEY_TITIPAN = 'pecahan_seru_titipan_v1'; // nilai yang belum bisa masuk antrean Firestore
const PESAN_BUKA_SEKALI = 'Buka aplikasi sekali saat ada internet, ya.';
const MAKS_BATCH = 400; // batas Firestore 500 per batch

const kabar = (nama) => window.dispatchEvent(new Event(nama));
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

// Menolak kalau janji belum selesai dalam waktu tertentu (internet tersambung tetapi macet).
function batas(janji, ms) {
  return Promise.race([janji, tunggu(ms).then(() => { throw Object.assign(new Error('terlalu lama'), { code: 'lama' }); })]);
}

function galat(pesan) {
  return Object.assign(new Error(pesan), { pesan });
}

// ── Siswa ──
let nilaiSiswa = [];
let tertunda = 0;
let kelasTerbaca;
const kelasSiap = new Promise((r) => { kelasTerbaca = r; });
let lepasSiswa = [];

const pernahMasuk = () => localStorage.getItem(KEY_PERNAH_MASUK) === '1';

function bacaTitipan() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY_TITIPAN));
    return Array.isArray(t) ? t : [];
  } catch (e) {
    return [];
  }
}

function tulisTitipan(daftar) {
  if (daftar.length) localStorage.setItem(KEY_TITIPAN, JSON.stringify(daftar));
  else localStorage.removeItem(KEY_TITIPAN);
  perbaruiNilai();
}

function dariDokumen(d) {
  const isi = d.data({ serverTimestamps: 'estimate' });
  return Data.normalkan({ ...isi, id: d.id, waktu: isi.dibuat && isi.dibuat.toMillis ? isi.dibuat.toMillis() : Date.now() });
}

// Panel guru hanya menampilkan isi Firestore. Siswa juga melihat nilai lama yang masih ada di HP-nya.
function perbaruiNilai() {
  if (authGuru.currentUser) Data.aturNilai(nilaiGuru, false);
  else Data.aturNilai([...nilaiSiswa, ...bacaTitipan().map((t, i) => Data.normalkan({ ...t, id: `titipan-${i}` }))], true);
  kabar('pecahan:awan');
  kabar('pecahan:nilai');
}

function pasangPendengarSiswa(uid) {
  lepasSiswa.forEach((f) => f());
  const gagal = (e) => {
    console.warn('Firestore:', e.code);
    setTimeout(() => { if (auth.currentUser && auth.currentUser.uid === uid) pasangPendengarSiswa(uid); }, 60000);
  };
  lepasSiswa = [
    onSnapshot(query(collection(db, 'percobaan'), where('uid', '==', uid)), { includeMetadataChanges: true }, (hasil) => {
      nilaiSiswa = hasil.docs.map(dariDokumen);
      tertunda = hasil.docs.filter((d) => d.metadata.hasPendingWrites).length;
      perbaruiNilai();
    }, gagal),
    onSnapshot(doc(db, 'kelas', KELAS_ID), (d) => {
      if (d.exists()) Data.terapkanPengaturan(d.data());
      if (d.exists() || !d.metadata.fromCache) kelasTerbaca();
    }, (e) => console.warn('Firestore:', e.code))
  ];
}

onAuthStateChanged(auth, (user) => {
  if (!user) return;
  localStorage.setItem(KEY_PERNAH_MASUK, '1');
  pasangPendengarSiswa(user.uid);
  kirimTitipan();
});

async function masukSiswa() {
  const pernah = pernahMasuk();
  try {
    await batas(auth.authStateReady(), pernah ? 2500 : 10000);
    if (!auth.currentUser) {
      if (!navigator.onLine) throw galat(PESAN_BUKA_SEKALI);
      await batas(signInAnonymously(auth), 15000);
    }
  } catch (e) {
    // Yang sudah pernah masuk tetap boleh belajar; nilainya dititipkan dulu di HP.
    if (!pernah) {
      if (/operation-not-allowed|admin-restricted/.test(e.code)) throw galat('Login siswa belum diaktifkan. Beri tahu gurumu, ya.');
      throw galat(PESAN_BUKA_SEKALI);
    }
  }
  await Promise.race([kelasSiap, tunggu(3000)]);
}

function titip(isi) {
  tulisTitipan([...bacaTitipan(), isi]);
}

// Sengaja tidak ditunggu: saat offline, addDoc baru selesai ketika internet kembali.
function kirim(isi) {
  const user = auth.currentUser;
  if (!user) {
    titip(isi);
    if (navigator.onLine) signInAnonymously(auth).catch(() => {});
    return;
  }
  const { waktu, ...data } = isi; // "waktu" hanya untuk tampilan selama dititipkan
  addDoc(collection(db, 'percobaan'), { ...data, uid: user.uid, dibuat: serverTimestamp() })
    .catch((e) => {
      console.warn('Nilai ditolak:', e.code);
      titip(isi);
    });
}

function kirimTitipan() {
  const daftar = bacaTitipan();
  if (!daftar.length || !auth.currentUser) return;
  tulisTitipan([]);
  daftar.forEach(kirim);
}

function simpanNilai(p) {
  kirim({
    kelasId: KELAS_ID,
    absen: p.absen,
    nama: p.nama,
    nilai: p.nilai,
    benar: p.benar,
    salah: p.salah,
    durasiTotal: p.durasiTotal,
    jawaban: p.jawaban,
    waktu: Date.now()
  });
}

window.addEventListener('online', () => {
  if (auth.currentUser) kirimTitipan();
  else if (bacaTitipan().length) signInAnonymously(auth).catch(() => {});
});

// ── Guru ──
let nilaiGuru = [];
let tertundaGuru = 0;
let statusGuru = 'memuat'; // memuat | siap | gagal
let namaGuru = '';
let lepasGuru = [];

const PESAN_LOGIN = [
  [/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/, 'Email atau kata sandi tidak cocok. Silakan periksa kembali!'],
  [/too-many-requests/, 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.'],
  [/user-disabled/, 'Akun ini dinonaktifkan di Firebase.'],
  [/operation-not-allowed/, 'Login email belum diaktifkan di Firebase Authentication.'],
  [/permission-denied/, 'Firestore menolak akses. Pastikan isi firestore.rules sudah di-Publish.'],
  [/network|unavailable|lama/, 'Tidak bisa terhubung. Periksa internet, lalu coba lagi.']
];

async function masukGuru(email, sandi) {
  if (!navigator.onLine) throw galat('Masuk guru membutuhkan internet.');
  try {
    const { user } = await batas(signInWithEmailAndPassword(authGuru, email, sandi), 20000);
    const akun = await batas(getDoc(doc(dbGuru, 'guru', user.uid)), 20000);
    if (!akun.exists()) throw galat('Akun ini belum terdaftar sebagai guru di koleksi "guru" Firestore.');
    namaGuru = Data.teksAman(akun.data().nama, 60) || 'Guru';
  } catch (e) {
    await signOut(authGuru).catch(() => {});
    if (e.pesan) throw e;
    const cocok = PESAN_LOGIN.find(([pola]) => pola.test(e.code));
    throw galat(cocok ? cocok[1] : `Gagal masuk (${e.code || 'tidak diketahui'}). Coba lagi.`);
  }
  pasangPendengarGuru();
  return namaGuru;
}

function pasangPendengarGuru() {
  lepasGuru.forEach((f) => f());
  statusGuru = 'memuat';
  nilaiGuru = [];
  perbaruiNilai();
  const kelas = doc(dbGuru, 'kelas', KELAS_ID);
  lepasGuru = [
    // Diurutkan menurut "dibuat" di nilai.js, jadi tidak perlu membuat indeks gabungan di Firebase.
    onSnapshot(query(collection(dbGuru, 'percobaan'), where('kelasId', '==', KELAS_ID)), { includeMetadataChanges: true }, (hasil) => {
      nilaiGuru = hasil.docs.map(dariDokumen);
      tertundaGuru = hasil.docs.filter((d) => d.metadata.hasPendingWrites).length;
      statusGuru = 'siap';
      perbaruiNilai();
    }, (e) => {
      console.warn('Firestore:', e.code);
      statusGuru = 'gagal';
      perbaruiNilai();
    }),
    onSnapshot(kelas, (d) => {
      if (d.exists()) { Data.terapkanPengaturan(d.data()); return; }
      if (d.metadata.fromCache) return;
      const { waktu, daftar } = Data.bacaPengaturan();
      setDoc(kelas, { nama: KELAS_NAMA, waktuPerSoal: waktu, daftarSiswa: daftar }).catch(() => {});
    }, (e) => console.warn('Firestore:', e.code))
  ];
}

async function keluarGuru() {
  lepasGuru.forEach((f) => f());
  lepasGuru = [];
  nilaiGuru = [];
  tertundaGuru = 0;
  await signOut(authGuru).catch(() => {});
  perbaruiNilai();
}

async function tulisBertahap(daftar, isiBatch) {
  for (let i = 0; i < daftar.length; i += MAKS_BATCH) {
    const batch = writeBatch(dbGuru);
    daftar.slice(i, i + MAKS_BATCH).forEach((x) => isiBatch(batch, x));
    await batch.commit();
  }
}

const milikAbsen = (absen) => nilaiGuru.filter((r) => r.absen === Number(absen));
const refPercobaan = (id) => doc(dbGuru, 'percobaan', id);

// daftar: [{ absen, tag, teks, otomatis, tanggal }]. Dipasang di semua percobaan siswa itu,
// supaya terbaca di HP mana pun yang dipakai siswa untuk mengerjakan.
function simpanCatatan(daftar) {
  const tulisan = daftar.flatMap(({ absen, tag, teks, otomatis, tanggal }) => milikAbsen(absen).map((r) => ({
    id: r.id,
    catatanGuru: {
      tag, teks, otomatis: !!otomatis, tanggal: tanggal || Data.sekarang(),
      ...(r.tanggalAsli ? { tanggalAsli: r.tanggalAsli } : {})
    }
  })));
  return tulisBertahap(tulisan, (batch, t) => batch.update(refPercobaan(t.id), { catatanGuru: t.catatanGuru }));
}

function hapusCatatan(absen) {
  return tulisBertahap(milikAbsen(absen), (batch, r) => batch.update(refPercobaan(r.id), {
    catatanGuru: r.tanggalAsli ? { tanggalAsli: r.tanggalAsli } : deleteField()
  }));
}

function hapusSemuaNilai() {
  return tulisBertahap(nilaiGuru, (batch, r) => batch.delete(refPercobaan(r.id)));
}

function simpanPengaturan({ waktu, daftar }) {
  return batas(setDoc(doc(dbGuru, 'kelas', KELAS_ID), {
    nama: KELAS_NAMA, waktuPerSoal: waktu, daftarSiswa: daftar
  }, { merge: true }), 10000);
}

// Memindahkan nilai, catatan, dan daftar kelas versi lama dari localStorage perangkat ini.
// Aman diulang: nilai yang sudah masuk dikenali dari id dokumennya.
async function imporDataLama() {
  const lama = Data.dataLama();
  const uid = authGuru.currentUser.uid;
  let masuk = 0;
  for (const r of lama.nilai) {
    const ref = refPercobaan(`lama-${r.id.replace(/[^\w-]/g, '')}-${r.absen}`);
    const ada = await batas(getDoc(ref), 20000);
    if (!ada.exists()) {
      await batas(setDoc(ref, {
        kelasId: KELAS_ID, absen: r.absen, nama: r.nama, uid,
        nilai: Math.min(100, Math.max(0, Math.round(r.nilai))),
        benar: r.correct, salah: r.total - r.correct,
        durasiTotal: r.durasiTotal, jawaban: r.jawaban, dibuat: serverTimestamp()
      }), 20000);
      masuk++;
    }
    if (!ada.exists() || !ada.data().catatanGuru) {
      await batas(updateDoc(ref, { catatanGuru: { tanggalAsli: r.tanggal } }), 20000);
    }
  }

  const sudahAda = Data.bacaCatatan();
  await batas(simpanCatatan(lama.catatan.filter((c) => !sudahAda[c.absen])), 20000);

  const kini = Data.bacaPengaturan();
  if (lama.pengaturan && !kini.daftar.some((s) => s.nama)) await simpanPengaturan(lama.pengaturan);

  Data.tandaiSudahImpor();
  return masuk;
}

// ── Pintu untuk script.js dan pwa.js ──
window.PecahanAwan = {
  masukSiswa, simpanNilai,
  masukGuru, keluarGuru, imporDataLama, simpanCatatan, hapusCatatan, hapusSemuaNilai, simpanPengaturan,
  guruMasuk: () => !!authGuru.currentUser,
  statusGuru: () => statusGuru,
  statusKirim: () => ({ mengirim: tertunda, dititip: bacaTitipan().length, guru: authGuru.currentUser ? tertundaGuru : 0 })
};
perbaruiNilai();
kabar('pecahan:awan-siap');
