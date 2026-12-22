/**
 * Sinkronisasi Turnamen HP Ular Tangga Pecahan lewat Firebase Realtime Database.
 * Hanya menyimpan data ruangan sementara (tanpa data pribadi selain nama panggilan).
 */
import { auth, authGuru, rtdb, rtdbGuru } from './firebase.js';
import { signInAnonymously } from './assets/firebase/firebase-auth.js';
import {
  ref, get, set, update, onValue, runTransaction, serverTimestamp
} from './assets/firebase/firebase-database.js';

const KEY_SESI = 'pecahan_ut_turnamen_v1';
const PLAYER_COLORS = [
  '#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c',
  '#0891b2', '#db2777', '#4f46e5', '#65a30d', '#0f172a'
];

let aktifDb = rtdb;
let aktifUid = '';
let lepasList = [];

function galat(pesan) {
  const err = new Error(pesan);
  err.pesan = pesan;
  return err;
}

function bacaSesiLokal() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_SESI));
    return raw && raw.code ? raw : null;
  } catch (e) {
    return null;
  }
}

function simpanSesiLokal(data) {
  try {
    localStorage.setItem(KEY_SESI, JSON.stringify(data));
  } catch (e) { /* penyimpanan penuh */ }
}

function hapusSesiLokal() {
  try {
    localStorage.removeItem(KEY_SESI);
  } catch (e) {}
}

async function ensureAuth(preferHost = false) {
  if (!navigator.onLine) throw galat('Mode Turnamen HP membutuhkan koneksi internet.');
  if (typeof authGuru.authStateReady === 'function') {
    await authGuru.authStateReady().catch(() => {});
  }
  if (preferHost && authGuru.currentUser) {
    aktifDb = rtdbGuru;
    aktifUid = authGuru.currentUser.uid;
    return { db: aktifDb, uid: aktifUid };
  }
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady().catch(() => {});
  }
  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch (e) {
      if (/operation-not-allowed|admin-restricted/.test(e.code || '')) {
        throw galat('Login anonim Firebase belum diaktifkan.');
      }
      throw galat('Gagal terhubung ke Firebase. Periksa internet, lalu coba lagi.');
    }
  }
  aktifDb = rtdb;
  aktifUid = auth.currentUser.uid;
  return { db: aktifDb, uid: aktifUid };
}

async function buatRuangan({ level, durationMin }) {
  const { db, uid } = await ensureAuth(true);
  let code = '';
  for (let i = 0; i < 8; i++) {
    const candidate = String(1000 + Math.floor(Math.random() * 9000));
    const snap = await get(ref(db, `rooms/${candidate}/meta`));
    if (!snap.exists() || snap.val()?.status === 'finished') {
      code = candidate;
      break;
    }
  }
  if (!code) throw galat('Gagal membuat kode ruangan unik. Coba lagi.');

  const meta = {
    code,
    hostUid: uid,
    status: 'waiting',
    level: ['mudah', 'sedang', 'sulit'].includes(level) ? level : 'mudah',
    durationMin: [20, 35, 60].includes(Number(durationMin)) ? Number(durationMin) : 20,
    createdAt: serverTimestamp()
  };

  await set(ref(db, `rooms/${code}`), { meta });
  simpanSesiLokal({ role: 'host', code, uid });
  return { code, uid, meta };
}

async function gabungRuangan({ code, name }) {
  const cleanCode = String(code || '').trim();
  const cleanName = String(name || '').trim().slice(0, 20);
  if (!/^\d{4}$/.test(cleanCode)) throw galat('Masukkan kode ruangan 4 angka yang valid.');
  if (!cleanName) throw galat('Masukkan nama panggilanmu terlebih dahulu.');

  const { db, uid } = await ensureAuth(false);
  const snap = await get(ref(db, `rooms/${cleanCode}`));
  if (!snap.exists()) throw galat(`Ruangan ${cleanCode} tidak ditemukan.`);

  const room = snap.val() || {};
  const meta = room.meta;
  if (!meta) throw galat(`Data ruangan ${cleanCode} tidak valid.`);

  const players = room.players || {};
  if (players[uid]) {
    if (meta.status === 'finished') throw galat('Turnamen di ruangan ini sudah selesai.');
    simpanSesiLokal({ role: 'player', code: cleanCode, uid, name: players[uid].name });
    return { code: cleanCode, uid, meta, player: players[uid], reconnected: true };
  }

  if (meta.status === 'finished') throw galat('Turnamen di ruangan ini sudah berakhir.');
  if (meta.status !== 'waiting') throw galat('Turnamen sudah dimulai. Tunggu sesi berikutnya ya!');

  const list = Object.values(players);
  if (list.length >= 10) throw galat('Ruangan sudah penuh (maksimal 10 siswa).');

  const usedIds = new Set(list.map((p) => Number(p.id)));
  let nextId = 1;
  while (usedIds.has(nextId) && nextId <= 10) nextId++;

  const playerData = {
    id: nextId,
    name: cleanName,
    color: PLAYER_COLORS[(nextId - 1) % PLAYER_COLORS.length],
    pos: 0,
    score: 0,
    correct: 0,
    wrong: 0,
    finished: false,
    finishOrder: 0,
    updatedAt: serverTimestamp()
  };

  await set(ref(db, `rooms/${cleanCode}/players/${uid}`), playerData);
  simpanSesiLokal({ role: 'player', code: cleanCode, uid, name: cleanName });
  return { code: cleanCode, uid, meta, player: playerData, reconnected: false };
}

async function cekSesiAktif() {
  const saved = bacaSesiLokal();
  if (!saved || !navigator.onLine) return null;
  try {
    const { db, uid } = await ensureAuth(saved.role === 'host');
    const snap = await get(ref(db, `rooms/${saved.code}`));
    if (!snap.exists()) {
      hapusSesiLokal();
      return null;
    }
    const room = snap.val() || {};
    const meta = room.meta || {};
    if (meta.status === 'finished') {
      hapusSesiLokal();
      return null;
    }
    if (saved.role === 'host') {
      if (meta.hostUid !== uid) {
        hapusSesiLokal();
        return null;
      }
      return { role: 'host', code: saved.code, uid, room };
    }
    const player = room.players && room.players[uid];
    if (!player) {
      hapusSesiLokal();
      return null;
    }
    return { role: 'player', code: saved.code, uid, room, player };
  } catch (e) {
    return null;
  }
}

async function mulaiRuangan(code) {
  const { db } = await ensureAuth(true);
  await update(ref(db, `rooms/${code}/meta`), {
    status: 'playing',
    startedAt: serverTimestamp()
  });
}

async function akhiriRuangan(code) {
  const { db } = await ensureAuth(true);
  await update(ref(db, `rooms/${code}/meta`), {
    status: 'finished'
  });
}

async function kirimProgres(code, uid, patch) {
  const db = aktifDb || rtdb;
  const targetUid = uid || aktifUid || (auth.currentUser && auth.currentUser.uid);
  if (!targetUid) {
    const res = await ensureAuth(false);
    return update(ref(res.db, `rooms/${code}/players/${res.uid}`), {
      ...patch,
      updatedAt: serverTimestamp()
    });
  }
  return update(ref(db, `rooms/${code}/players/${targetUid}`), {
    ...patch,
    updatedAt: serverTimestamp()
  });
}

async function klaimFinis(code) {
  const { db } = await ensureAuth(false);
  const res = await runTransaction(ref(db, `rooms/${code}/finishCounter`), (cur) => {
    const n = Number(cur) || 0;
    return n >= 10 ? 10 : n + 1;
  });
  return Number(res.snapshot.val()) || 1;
}

function lepasRuangan() {
  lepasList.forEach((off) => {
    try { off(); } catch (e) {}
  });
  lepasList = [];
}

function dengarkanRuangan(code, { onRoom, onConn, onOffset, onError }) {
  lepasRuangan();
  const db = aktifDb;

  const offRoom = onValue(ref(db, `rooms/${code}`), (snap) => {
    onRoom && onRoom(snap.exists() ? snap.val() : null);
  }, (err) => {
    onError && onError(err);
  });

  const offConn = onValue(ref(db, '.info/connected'), (snap) => {
    onConn && onConn(!!snap.val());
  });

  const offOffset = onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
    onOffset && onOffset(Number(snap.val()) || 0);
  });

  lepasList = [offRoom, offConn, offOffset];
  return lepasRuangan;
}

window.PecahanTurnamen = {
  buatRuangan,
  gabungRuangan,
  cekSesiAktif,
  mulaiRuangan,
  akhiriRuangan,
  kirimProgres,
  klaimFinis,
  dengarkanRuangan,
  lepasRuangan,
  bacaSesiLokal,
  hapusSesiLokal
};

window.dispatchEvent(new Event('pecahan:turnamen-siap'));
