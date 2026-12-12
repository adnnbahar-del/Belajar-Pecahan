/**
 * Level Mudah, Sedang, dan Sulit untuk ketiga game.
 *   Mudah  : penyebut sama
 *   Sedang : satu penyebut kelipatan penyebut lain (1/2 dan 3/4)
 *   Sulit  : penyebut berbeda dan bukan kelipatan (2/3 dan 3/5)
 *
 * Level berikutnya terbuka setelah mendapat minimal 2 bintang. Bintang disimpan di perangkat,
 * terpisah untuk setiap nomor absen. Guru bisa membuka semua level.
 *
 * Dimuat setelah latihan.js; dinyalakan oleh script.js lewat PecahanLevel.mulai(alat).
 */
(function () {
  'use strict';

  const { kpk, nilai, tulis, kocok, cari, pecahanAcak, hitung, bandingBebas } = window.PecahanLatihan.alat;
  const KEY = 'pecahan_seru_level_v1'; // { [absen]: { [game]: { mudah: 3, sedang: 2 } } }
  const LEVEL = [
    { id: 'mudah', nama: 'Mudah' },
    { id: 'sedang', nama: 'Sedang' },
    { id: 'sulit', nama: 'Sulit' }
  ];
  const SYARAT = 2; // bintang minimal untuk membuka level berikutnya
  const PENYEBUT = [2, 3, 4, 5, 6, 8, 10];

  let alat = null;   // { sfx, siswa, permainan: { [game]: fungsi memulai game } } dari script.js
  const aktif = {};  // { [game]: indeks level yang sedang dimainkan }

  // ── Progres ──
  function bacaSemua() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      return data && typeof data === 'object' ? data : {};
    } catch (e) {
      return {};
    }
  }

  function bintang(game, i) {
    const milik = bacaSemua()[alat.siswa().absen] || {};
    return (milik[game] && milik[game][LEVEL[i].id]) || 0;
  }

  function terbuka(game, i) {
    return i === 0 || alat.siswa().role === 'admin' || bintang(game, i - 1) >= SYARAT;
  }

  function tertinggi(game) {
    return terbuka(game, 2) && terbuka(game, 1) ? 2 : terbuka(game, 1) ? 1 : 0;
  }

  function simpan(game, i, jumlah) {
    const { role, absen } = alat.siswa();
    if (role !== 'siswa' || jumlah <= bintang(game, i)) return;
    const semua = bacaSemua();
    semua[absen] = semua[absen] || {};
    semua[absen][game] = { ...semua[absen][game], [LEVEL[i].id]: jumlah };
    try {
      localStorage.setItem(KEY, JSON.stringify(semua));
    } catch (e) {
      // Memori HP penuh: game tetap bisa dimainkan, hanya progresnya tidak tersimpan.
    }
  }

  // Dipanggil saat game selesai. benar = jawaban yang tepat pada percobaan pertama.
  function selesai(game, benar, total) {
    const i = aktif[game];
    const persen = total ? benar / total : 0;
    const jumlah = persen >= 0.9 ? 3 : persen >= 0.6 ? 2 : 1;
    const berikut = LEVEL[i + 1];
    const tadinya = berikut && terbuka(game, i + 1);
    simpan(game, i, jumlah);
    tampilkan(game);

    const boleh = berikut && terbuka(game, i + 1);
    let pesan = '';
    if (boleh && !tadinya) pesan = `🔓 Level ${berikut.nama} terbuka!`;
    else if (berikut && !boleh) pesan = `Dapatkan ${SYARAT} bintang untuk membuka level ${berikut.nama}. Ayo coba lagi!`;
    else if (!berikut && jumlah >= SYARAT) pesan = 'Hebat! Kamu menaklukkan level Sulit!';
    return { bintang: jumlah, pesan, berikut: boleh ? { nama: berikut.nama, main: () => pilih(game, i + 1) } : null };
  }

  // ── Tombol level ──
  function tampilkan(game) {
    const wadah = document.querySelector(`.level-bar[data-game="${game}"]`);
    wadah.innerHTML = `
      <div class="level-tombol" role="group" aria-label="Pilih level">${LEVEL.map((l, i) => {
        const buka = terbuka(game, i);
        const jumlah = bintang(game, i);
        return `<button type="button" class="btn-level${i === aktif[game] ? ' active' : ''}${buka ? '' : ' terkunci'}" aria-pressed="${i === aktif[game]}">
          <span>${l.nama}</span>
          <small aria-label="${buka ? `${jumlah} dari 3 bintang` : 'terkunci'}">${buka ? '★'.repeat(jumlah) + '☆'.repeat(3 - jumlah) : '🔒'}</small>
        </button>`;
      }).join('')}</div>
      <p class="level-pesan" role="status"></p>`;
    wadah.querySelectorAll('.btn-level').forEach((b, i) => b.addEventListener('click', () => {
      if (terbuka(game, i)) {
        alat.sfx.click();
        pilih(game, i);
        return;
      }
      alat.sfx.wrong();
      wadah.querySelector('.level-pesan').textContent =
        `Dapatkan ${SYARAT} bintang di level ${LEVEL[i - 1].nama} dulu, ya!`;
    }));
  }

  function pilih(game, i) {
    aktif[game] = i;
    tampilkan(game);
    alat.permainan[game]();
  }

  // Dipanggil setiap masuk arena game, karena HP bisa dipakai bergantian.
  function siapkan() {
    Object.keys(alat.permainan).forEach((game) => {
      aktif[game] = tertinggi(game);
      tampilkan(game);
    });
  }

  const kini = (game) => LEVEL[aktif[game]].id;

  // ── Pembuat soal ──
  function jenis(b, d) {
    if (b === d) return 'mudah';
    return b % d === 0 || d % b === 0 ? 'sedang' : 'sulit';
  }

  function pasangan(level, penyebut = PENYEBUT, maks = 24) {
    return cari(() => {
      const p = pecahanAcak(penyebut);
      const q = pecahanAcak(penyebut);
      return jenis(p[1], q[1]) === level && kpk(p[1], q[1]) <= maks ? [p, q] : null;
    });
  }

  // Level Mudah: hitungan dan perbandingan dengan penyebut sama.
  function hitungSama(tanda) {
    const [[a, d], [c]] = pasangan('mudah', [4, 5, 6, 8, 10]);
    const tambah = tanda > 0;
    const hasil = a + tanda * c;
    const pecahan = [[hasil, d], [tambah ? a + c : hasil, 2 * d], [tambah ? Math.abs(a - c) : a + c, d], [hasil + 1, d]];
    if (hasil <= 0 || hasil >= d || a === c || new Set(pecahan.map(nilai)).size < 4) return null;
    const op = tambah ? '+' : '−';
    return {
      tanya: `Berapa hasil ${a}/${d} ${op} ${c}/${d}?`,
      pilihan: pecahan.map((p, i) => ({ teks: tulis(p), benar: i === 0 })),
      singkat: `Penyebutnya sama, jadi cukup hitung pembilangnya: ${a} ${op} ${c} = ${hasil}, dan penyebutnya tetap ${d}.`
    };
  }

  function bandingSama() {
    const [p, q] = pasangan('mudah', [4, 5, 6, 8, 10]);
    if (p[0] === q[0]) return null;
    const [besar, kecil] = p[0] > q[0] ? [p, q] : [q, p];
    return {
      tanya: `Mana yang lebih besar, ${tulis(p)} atau ${tulis(q)}?`,
      pilihan: [{ teks: tulis(besar), benar: true }, { teks: tulis(kecil) }, { teks: 'Sama besar' }],
      singkat: `Penyebutnya sama, dan ${besar[0]} lebih besar dari ${kecil[0]}, jadi ${tulis(besar)} lebih besar.`
    };
  }

  // Soal Ular Tangga dalam bentuk yang sama dengan UT_QUESTIONS di script.js.
  function soalUlarTangga(level) {
    const s = cari(() => {
      const acak = Math.floor(Math.random() * 3);
      if (level === 'mudah') return acak === 2 ? bandingSama() : hitungSama(acak ? -1 : 1);
      return acak === 2 ? bandingBebas(pasangan(level)) : hitung(acak ? -1 : 1, null, pasangan(level));
    });
    const pilihan = kocok(s.pilihan);
    return { q: s.tanya, vis: 'none', opts: pilihan.map((p) => p.teks), ans: pilihan.findIndex((p) => p.benar), explain: s.singkat };
  }

  const PELANGGAN = [['🦊', 'Pak Rubah'], ['🐼', 'Mimi Panda'], ['🐱', 'Kucing Muezza'], ['🐰', 'Kelinci Cici'], ['🦁', 'Singa Leo']];

  // Pesanan Koki Pizza level Sedang dan Sulit. Pizza dipotong "den" bagian, topping dipasang di "num" bagian.
  function pesananPizza(level) {
    const sudah = new Set();
    return PELANGGAN.map(([avatar, name]) => cari(() => {
      const o = level === 'sedang' ? pesananSenilai() : pesananGabungan();
      const ciri = JSON.stringify(o && o.bagian);
      if (!o || sudah.has(ciri)) return null;
      sudah.add(ciri);
      return { ...o, avatar, name };
    }));
  }

  function rapikanPilihan(num, den, pengecoh) {
    const teks = new Set([nilai([num, den])]);
    const salah = pengecoh.filter((p) => {
      if (p[0] < 1 || p[0] > p[1] || teks.has(nilai(p))) return false;
      teks.add(nilai(p));
      return true;
    }).slice(0, 3);
    return [{ num, den, correct: true }, ...salah.map(([n, d]) => ({ num: n, den: d, correct: false }))];
  }

  function pesananSenilai() {
    const [a, b] = pecahanAcak([2, 3, 4, 5, 6]);
    const kali = 2 + Math.floor(Math.random() * 3);
    const den = b * kali;
    const num = a * kali;
    if (den > 12) return null;
    return {
      num, den, bagian: [[a, b]],
      speech: `Aku mau topping di ${a}/${b} pizza. Pizzanya dipotong ${den}, ya!`,
      petunjuk: `Cari pecahan yang senilai dengan ${a}/${b}, tapi penyebutnya ${den}.`,
      tanya: `${a}/${b} pizza sama dengan ...`,
      bantuan: `Penyebut ${b} dikali ${kali} menjadi ${den}, jadi pembilang ${a} juga dikali ${kali}.`,
      pilihan: rapikanPilihan(num, den, [[a, den], [num + 1, den], [num - 1, den], [num + 2, den]])
    };
  }

  function pesananGabungan() {
    const [p, q] = pasangan('sulit', [2, 3, 4, 5, 6], 12);
    const den = kpk(p[1], q[1]);
    const x = (p[0] * den) / p[1];
    const y = (q[0] * den) / q[1];
    if (x + y > den) return null;
    return {
      num: x + y, den, bagian: [p, q],
      speech: `Aku mau keju di ${tulis(p)} pizza dan sosis di ${tulis(q)} pizza yang lain!`,
      petunjuk: `Pizza dipotong ${den}. Samakan dulu penyebutnya jadi ${den}, lalu jumlahkan.`,
      tanya: `${tulis(p)} + ${tulis(q)} = ...`,
      bantuan: `${tulis(p)} = ${x}/${den} dan ${tulis(q)} = ${y}/${den}. Sekarang jumlahkan pembilangnya.`,
      pilihan: rapikanPilihan(x + y, den, [[p[0] + q[0], p[1] + q[1]], [p[0] + q[0], den], [x + y - 1, den], [x + y + 1, den], [x + y - 2, den]])
    };
  }

  // Lima ronde Timbangan. Di Sedang dan Sulit ada satu ronde yang sama berat.
  function rondeTimbangan(level) {
    const acakTanpaSederhana = () => {
      const den = PENYEBUT[Math.floor(Math.random() * PENYEBUT.length)];
      return [1 + Math.floor(Math.random() * (den - 1)), den];
    };
    const sudah = new Set();
    const iSama = level === 'mudah' ? -1 : Math.floor(Math.random() * 5);
    return Array.from({ length: 5 }, (_, i) => cari(() => {
      const p = acakTanpaSederhana();
      const q = acakTanpaSederhana();
      const k = kpk(p[1], q[1]);
      const x = (p[0] * k) / p[1];
      const y = (q[0] * k) / q[1];
      const ciri = [p, q].map(tulis).sort().join();
      if (jenis(p[1], q[1]) !== level || k > 24 || (x === y) !== (i === iSama) || sudah.has(ciri)) return null;
      sudah.add(ciri);
      const tanda = x > y ? 'lebih besar dari' : x < y ? 'lebih kecil dari' : 'sama dengan';
      const akhir = `jadi ${tulis(p)} ${tanda} ${tulis(q)}.`;
      return {
        left: { num: p[0], den: p[1] },
        right: { num: q[0], den: q[1] },
        ans: x > y ? 'greater' : x < y ? 'lesser' : 'equal',
        explanation: p[1] === q[1]
          ? `Penyebutnya sama, dan ${x} ${tanda} ${y}, ${akhir}`
          : `Penyebutnya disamakan: ${tulis(p)} = ${x}/${k} dan ${tulis(q)} = ${y}/${k}, ${akhir}`
      };
    }));
  }

  function mulai(alatBaru) {
    alat = alatBaru;
    siapkan();
  }

  window.PecahanLevel = { mulai, siapkan, kini, selesai, soalUlarTangga, pesananPizza, rondeTimbangan };
})();
