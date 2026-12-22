/**
 * Sambungan ke Firebase. Dipakai oleh awan.js.
 *
 * Konfigurasi di bawah memang boleh terlihat umum; yang menjaga data adalah firestore.rules.
 * SDK disimpan di assets/firebase/ (bukan dari CDN) supaya aplikasi tetap bisa dibuka tanpa internet.
 */
import { initializeApp } from './assets/firebase/firebase-app.js';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence
} from './assets/firebase/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache
} from './assets/firebase/firebase-firestore.js';
import { getDatabase } from './assets/firebase/firebase-database.js';

const firebaseConfig = {
  apiKey: 'AIzaSyD2UjW97IZM6KSmT_7SWuRs9tRVF6-PCgY',
  authDomain: 'belajar-pecahan.firebaseapp.com',
  databaseURL: 'https://belajar-pecahan-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'belajar-pecahan',
  storageBucket: 'belajar-pecahan.firebasestorage.app',
  messagingSenderId: '997218223143',
  appId: '1:997218223143:web:f8a0ff2cd8080002fcba02'
};

export const KELAS_ID = '6-sdn1-sukaraja';
export const KELAS_NAMA = 'VI SDN 1 Sukaraja';

// Siswa: sesi dan antrean nilai tersimpan di HP.
const app = initializeApp(firebaseConfig);
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
export const rtdb = getDatabase(app);

// Guru memakai sambungan terpisah. Kalau digabung, login guru di HP siswa akan menghapus sesi siswa
// beserta nilai yang masih mengantre. Sesi dan nilai sekelas sengaja tidak disimpan di perangkat.
const appGuru = initializeApp(firebaseConfig, 'guru');
export const authGuru = initializeAuth(appGuru, { persistence: inMemoryPersistence });
export const dbGuru = initializeFirestore(appGuru, { localCache: memoryLocalCache() });
export const rtdbGuru = getDatabase(appGuru);
