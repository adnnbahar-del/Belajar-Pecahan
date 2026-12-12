/**
 * Menu "Latihan" (3 tingkat, tanpa batas waktu) dan banner remedial.
 * Hasil latihan tidak disimpan dan tidak dikirim ke panel guru.
 *
 * Juga berisi alat gambar pecahan yang dipakai kuis dan aktivitas.js.
 * Dimuat setelah nilai.js; dinyalakan oleh script.js lewat PecahanLatihan.mulai(alat).
 */
(function () {
  'use strict';

  const Data = window.PecahanData;
  let alat = null; // { sfx, confetti, pizza, siswa, bukaLayar } dari script.js

  // ── Alat hitung ──
  const fpb = (a, b) => (b ? fpb(b, a % b) : a);
  const kpk = (...d) => d.reduce((a, b) => (a * b) / fpb(a, b));
  const nilai = ([n, d]) => n / d;
  const tulis = ([n, d]) => `${n}/${d}`;
  const sederhanakan = ([n, d]) => [n / fpb(n, d), d / fpb(n, d)];
  const bulat = (dari, sampai) => dari + Math.floor(Math.random() * (sampai - dari + 1));
  const pilih = (daftar) => daftar[bulat(0, daftar.length - 1)];

  function kocok(daftar) {
    const a = [...daftar];
    for (let i = a.length - 1; i > 0; i--) {
      const j = bulat(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Mengulang "buat" sampai menghasilkan sesuatu (bukan null).
  function cari(buat) {
    for (;;) {
      const hasil = buat();
      if (hasil) return hasil;
    }
  }

  function pecahanAcak(penyebut) {
    return cari(() => {
      const d = pilih(penyebut);
      const n = bulat(1, d - 1);
      return fpb(n, d) === 1 ? [n, d] : null;
    });
  }

  // ── Alat tampilan ──
  function pec([n, d]) {
    return `<span class="pec" role="img" aria-label="${n} per ${d}"><span>${n}</span><span>${d}</span></span>`;
  }

  // Teks biasa menjadi HTML aman; "1/2" ditulis bersusun.
  function html(teks) {
    return Data.aman(teks).replace(/(\d+)\/(\d+)/g, (_, n, d) => pec([n, d]));
  }

  function balok([n, d]) {
    const kotak = Array.from({ length: d }, (_, i) => `<span class="bar-cell${i < n ? ' active' : ''}"></span>`);
    return `<div class="fraction-strip balok" role="img" aria-label="${n} dari ${d} bagian">${kotak.join('')}</div>`;
  }

  // Gambar pembanding. g = { jenis: 'pizza' | 'balok', isi: [[1, 2], [1, 3]] }
  function gambar(g) {
    if (!g) return '';
    return `<div class="banding banding-${g.jenis}">${g.isi.map((p) => `
      <figure>${g.jenis === 'pizza' ? alat.pizza(p[0], p[1], '#f59e0b') : balok(p)}<figcaption>${pec(p)}</figcaption></figure>`).join('')}
    </div>`;
  }

  // Kotak pesan untuk kesalahan yang dikenali.
  function kotakPesan(pesan, g) {
    if (!pesan) return '';
    return `<div class="pesan-khusus"><p>💡 ${html(pesan)}</p>${gambar(g)}</div>`;
  }

  // ── Pembuat soal ──
  // Setiap pilihan salah dibuat dari kesalahan yang sering terjadi dan punya pesannya sendiri.
  const PESAN_POTONGAN = 'Penyebut lebih besar berarti potongannya lebih kecil. Coba lihat pizzanya!';

  function arsir() {
    const d = pilih([3, 4, 5, 6, 8]);
    const n = bulat(1, d - 1);
    if (n * 2 === d) return null;
    return {
      tanya: 'Berapa bagian pizza yang berwarna?',
      gambar: { n, d },
      pilihan: [
        { teks: tulis([n, d]), benar: true },
        { teks: tulis([d - n, d]), pesan: `Itu bagian yang tidak berwarna. Yang berwarna ada ${n} potong.` },
        { teks: tulis([d, n]), pesan: 'Terbalik! Jumlah semua potongan ditulis di bawah.' },
        { teks: tulis([n, d - n]), pesan: `Penyebut adalah SEMUA potongan, yaitu ${d}. Bukan hanya yang tidak berwarna.` }
      ],
      jelas: `Semua potongan ada ${d}, jadi penyebutnya ${d}. Yang berwarna ada ${n}, jadi pembilangnya ${n}.`
    };
  }

  function makna() {
    const [n, d] = pecahanAcak([3, 4, 5, 6, 8]);
    const atas = Math.random() < 0.5;
    const semua = { teks: 'Jumlah semua potongan yang sama besar', pesan: `Itu arti penyebut, angka ${d} di bawah.` };
    const diambil = { teks: 'Jumlah potongan yang diambil', pesan: `Itu arti pembilang, angka ${n} di atas.` };
    return {
      tanya: `Kue dipotong sama besar, lalu dimakan ${n}/${d} bagian. Angka ${atas ? n : d} menunjukkan apa?`,
      pilihan: [
        { ...semua, benar: !atas },
        { ...diambil, benar: atas },
        { teks: 'Jumlah potongan yang tersisa', pesan: `Yang tersisa ada ${d - n} potong. Angka ${d - n} tidak tertulis di pecahan ${n}/${d}.` }
      ],
      jelas: `Pada ${n}/${d}, angka atas (${n}) adalah potongan yang diambil. Angka bawah (${d}) adalah semua potongan.`,
      gambarJelas: { jenis: 'pizza', isi: [[n, d]] }
    };
  }

  function senilai() {
    const [a, b] = pecahanAcak([2, 3, 4, 5]);
    const k = bulat(2, 4);
    return {
      tanya: `Pecahan mana yang senilai dengan ${a}/${b}?`,
      pilihan: [
        { teks: tulis([a * k, b * k]), benar: true },
        {
          teks: tulis([a + k, b + k]),
          pesan: `Kamu menambah ${k} di atas dan di bawah. Pecahan senilai didapat dengan mengalikan, bukan menambah.`,
          gambar: { jenis: 'balok', isi: [[a, b], [a + k, b + k]] }
        },
        { teks: tulis([a, b * k]), pesan: `Hanya penyebutnya yang dikali ${k}. Pembilangnya juga harus dikali ${k}.` },
        { teks: tulis([a * k, b]), pesan: `Hanya pembilangnya yang dikali ${k}. Penyebutnya juga harus dikali ${k}.` }
      ],
      jelas: `Pembilang dan penyebut sama-sama dikali ${k}. Hasilnya ${a * k}/${b * k}. Panjang cokelatnya sama!`,
      gambarJelas: { jenis: 'balok', isi: [[a, b], [a * k, b * k]] }
    };
  }

  function sederhana() {
    const [a, b] = pecahanAcak([2, 3, 4, 5]);
    const k = pilih([4, 6]);
    const n = a * k;
    const d = b * k;
    return {
      tanya: `Apa bentuk paling sederhana dari ${n}/${d}?`,
      pilihan: [
        { teks: tulis([a, b]), benar: true },
        { teks: tulis([n / 2, d / 2]), pesan: 'Pecahan ini memang senilai, tapi masih bisa dibagi lagi.' },
        { teks: tulis([a, d]), pesan: `Hanya pembilangnya yang dibagi ${k}. Penyebutnya juga harus dibagi ${k}.` },
        { teks: tulis([n, b]), pesan: `Hanya penyebutnya yang dibagi ${k}. Pembilangnya juga harus dibagi ${k}.` }
      ],
      jelas: `Pembilang dan penyebut sama-sama dibagi ${k}. Hasilnya ${a}/${b}.`,
      gambarJelas: { jenis: 'balok', isi: [[n, d], [a, b]] }
    };
  }

  function bandingPembilangSama() {
    const a = bulat(1, 3);
    const [b, c] = kocok([2, 3, 4, 5, 6, 8].filter((d) => d > a));
    const besar = [a, Math.min(b, c)];
    const kecil = [a, Math.max(b, c)];
    const g = { jenis: 'pizza', isi: [kecil, besar] };
    return {
      tanya: `Mana yang lebih besar, ${a}/${b} atau ${a}/${c}?`,
      pilihan: [
        { teks: tulis(besar), benar: true },
        { teks: tulis(kecil), pesan: PESAN_POTONGAN, gambar: g },
        { teks: 'Sama besar', pesan: 'Pembilangnya memang sama, tapi ukuran potongannya berbeda. Coba lihat pizzanya!', gambar: g }
      ],
      jelas: `Pembilangnya sama-sama ${a}. Penyebut ${besar[1]} lebih kecil, jadi potongannya lebih besar. Maka ${tulis(besar)} lebih besar.`
    };
  }

  // pasangan: dua pecahan yang sudah dipilih (dipakai level.js), atau kosong untuk acak.
  function bandingBebas(pasangan) {
    const [p, q] = pasangan || [pecahanAcak([2, 3, 4, 5, 6, 8]), pecahanAcak([2, 3, 4, 5, 6, 8])];
    const k = kpk(p[1], q[1]);
    if (p[0] === q[0] || p[1] === q[1] || k > 24) return null;
    const [besar, kecil] = nilai(p) > nilai(q) ? [p, q] : [q, p];
    const x = (besar[0] * k) / besar[1];
    const y = (kecil[0] * k) / kecil[1];
    const pesan = `Jangan hanya melihat angkanya. Samakan dulu penyebutnya jadi ${k}, baru bandingkan.`;
    const g = { jenis: 'balok', isi: [kecil, besar] };
    return {
      tanya: `Mana yang lebih besar, ${tulis(p)} atau ${tulis(q)}?`,
      pilihan: [
        { teks: tulis(besar), benar: true },
        { teks: tulis(kecil), pesan, gambar: g },
        { teks: 'Sama besar', pesan, gambar: g }
      ],
      jelas: `${tulis(besar)} = ${x}/${k} dan ${tulis(kecil)} = ${y}/${k}. Karena ${x} lebih besar dari ${y}, maka ${tulis(besar)} lebih besar.`,
      singkat: `${tulis(besar)} = ${x}/${k} dan ${tulis(kecil)} = ${y}/${k}, jadi ${tulis(besar)} lebih besar.`
    };
  }

  function urut() {
    const isi = [1, 2, 3].map(() => pecahanAcak([2, 3, 4, 5, 6, 8]));
    const k = kpk(...isi.map((p) => p[1]));
    if (new Set(isi.map((p) => p[1])).size < 3 || k > 24) return null;
    const [a, b, c] = [...isi].sort((p, q) => nilai(p) - nilai(q));
    const baris = (...p) => p.map(tulis).join(', ');
    const sama = [a, b, c].map(([n, d]) => `${tulis([n, d])} = ${(n * k) / d}/${k}`).join(', ');
    const pesan = `Samakan dulu semua penyebutnya jadi ${k}, lalu urutkan pembilangnya.`;
    const salah = kocok([[a, c, b], [b, a, c], [b, c, a], [c, a, b]]).slice(0, 2);
    return {
      tanya: `Urutkan dari yang terkecil: ${baris(...isi)}`,
      pilihan: [
        { teks: baris(a, b, c), benar: true },
        { teks: baris(c, b, a), pesan: 'Kamu mengurutkan dari yang terbesar. Mulai dari yang terkecil, ya!' },
        ...salah.map((s) => ({ teks: baris(...s), pesan }))
      ],
      jelas: `Samakan penyebutnya jadi ${k}: ${sama}.`,
      gambarJelas: { jenis: 'balok', isi: [a, b, c] }
    };
  }

  // Penjumlahan dan pengurangan berpenyebut berbeda. tanda: 1 atau -1.
  function hitung(tanda, tanya, pasangan) {
    const tambah = tanda > 0;
    const [p, q] = pasangan || [pecahanAcak([2, 3, 4, 5, 6, 8, 10]), pecahanAcak([2, 3, 4, 5, 6, 8, 10])];
    const k = kpk(p[1], q[1]);
    if (p[1] === q[1] || k > 24) return null;

    const x = (p[0] * k) / p[1];
    const y = (q[0] * k) / q[1];
    const atas = x + tanda * y;
    const atasSalah = p[0] + tanda * q[0];
    const bawahSalah = tambah ? p[1] + q[1] : Math.abs(p[1] - q[1]);
    if (atas <= 0 || atas >= k - 1 || atasSalah <= 0 || bawahSalah < 2) return null;

    const benar = sederhanakan([atas, k]);
    const pecahan = [benar, [atasSalah, bawahSalah], [atasSalah, k], sederhanakan([atas + 1, k])];
    if (new Set(pecahan.map(nilai)).size < 4) return null;

    const op = tambah ? '+' : '−';
    const ringkas = benar[1] === k ? '' : ` Disederhanakan menjadi ${tulis(benar)}.`;
    return {
      tanya: tanya ? tanya(tulis(p), tulis(q)) : `Berapa hasil ${tulis(p)} ${op} ${tulis(q)}?`,
      pilihan: [
        { teks: tulis(pecahan[0]), benar: true },
        {
          teks: tulis(pecahan[1]),
          pesan: `Kamu ${tambah ? 'menjumlahkan' : 'mengurangkan'} penyebutnya. Samakan dulu penyebutnya jadi ${k}, ya!`
        },
        {
          teks: tulis(pecahan[2]),
          pesan: `Penyebutnya sudah jadi ${k}, tapi pembilangnya belum ikut diubah. ${tulis(p)} = ${x}/${k} dan ${tulis(q)} = ${y}/${k}.`
        },
        { teks: tulis(pecahan[3]), pesan: `Sedikit lagi! Hitung ulang pembilangnya: ${x} ${op} ${y}.` }
      ],
      jelas: `Samakan penyebutnya jadi ${k}: ${tulis(p)} = ${x}/${k} dan ${tulis(q)} = ${y}/${k}. Lalu ${x}/${k} ${op} ${y}/${k} = ${atas}/${k}.${ringkas}`,
      singkat: `Samakan dulu penyebutnya: ${x}/${k} ${op} ${y}/${k} = ${atas}/${k}${ringkas ? ` = ${tulis(benar)}` : ''}.`,
      gambarJelas: { jenis: 'balok', isi: [[x, k], [y, k], [atas, k]] }
    };
  }

  const CERITA = [
    [1, (p, q) => `Ibu memakai ${p} kg tepung untuk kue dan ${q} kg tepung untuk roti. Berapa kg tepung yang dipakai Ibu?`],
    [1, (p, q) => `Rani berjalan ${p} km ke toko, lalu ${q} km ke sekolah. Berapa km Rani berjalan?`],
    [-1, (p, q) => `Pita Sinta panjangnya ${p} meter. Dipakai ${q} meter. Berapa meter sisa pitanya?`],
    [-1, (p, q) => `Ada ${p} liter susu di botol. Diminum ${q} liter. Berapa liter susu yang tersisa?`]
  ];

  const PEMBUAT = {
    arsir, makna, senilai, sederhana, bandingPembilangSama, bandingBebas, urut,
    jumlah: () => hitung(1),
    kurang: () => hitung(-1),
    cerita: () => hitung(...pilih(CERITA))
  };

  // tujuan: lihat PecahanData.TUJUAN di nilai.js
  const TINGKAT = [
    { judul: 'Arti Pecahan & Pecahan Senilai', ikon: '🍕', tujuan: ['TP1', 'TP2'], tipe: ['arsir', 'senilai', 'makna', 'sederhana'] },
    { judul: 'Membandingkan & Mengurutkan', ikon: '⚖️', tujuan: ['TP3'], tipe: ['bandingPembilangSama', 'bandingBebas', 'urut'] },
    { judul: 'Menjumlahkan & Mengurangkan', ikon: '🍫', tujuan: ['TP4'], tipe: ['jumlah', 'kurang', 'cerita'] }
  ];

  function buatSoal(tipe, sebelumnya) {
    return cari(() => {
      const s = PEMBUAT[tipe]();
      if (!s || new Set(s.pilihan.map((p) => p.teks)).size < s.pilihan.length) return null;
      s.ciri = JSON.stringify([s.tanya, s.gambar]);
      if (s.ciri === sebelumnya) return null;
      return { ...s, tipe, pilihan: kocok(s.pilihan) };
    });
  }

  // ── Layar latihan ──
  const el = (id) => document.getElementById(id);
  let tingkat = 0;   // indeks TINGKAT yang sedang dikerjakan
  let giliran = 0;   // urutan tipe soal
  let jumlahBenar = 0;
  let jumlahSoal = 0;
  let soal = null;

  function bukaPilihan() {
    const saran = saranRemedial();
    el('latihanMain').classList.add('hidden');
    el('latihanPilih').classList.remove('hidden');
    el('latihanPilih').innerHTML = TINGKAT.map((t, i) => `
      <button type="button" class="tingkat-kartu${saran && saran.tingkat === i ? ' disarankan' : ''}" data-tingkat="${i}">
        <span class="tingkat-ikon">${t.ikon}</span>
        <span class="tingkat-isi">
          <strong>Tingkat ${i + 1}</strong>
          <span>${Data.aman(t.judul)}</span>
          ${saran && saran.tingkat === i ? '<em>Mulai dari sini, ya!</em>' : ''}
        </span>
        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
      </button>`).join('');
    el('latihanPilih').querySelectorAll('[data-tingkat]').forEach((b) => {
      b.addEventListener('click', () => mulaiTingkat(Number(b.dataset.tingkat)));
    });
    tampilkanBanner();
  }

  function mulaiTingkat(i) {
    alat.sfx.pop();
    tingkat = i;
    giliran = 0;
    jumlahBenar = 0;
    jumlahSoal = 0;
    el('latihanPilih').classList.add('hidden');
    el('latihanMain').classList.remove('hidden');
    el('latihanBanner').innerHTML = '';
    el('latihanTingkat').textContent = `Tingkat ${i + 1}: ${TINGKAT[i].judul}`;
    tampilkanSoal(TINGKAT[i].tipe[0]);
  }

  function soalBerikutnya() {
    giliran++;
    const { tipe } = TINGKAT[tingkat];
    tampilkanSoal(tipe[giliran % tipe.length]);
  }

  function tulisHitungan() {
    el('latihanHitungan').textContent = `Benar: ${jumlahBenar} dari ${jumlahSoal}`;
  }

  function tampilkanSoal(tipe) {
    soal = buatSoal(tipe, soal && soal.ciri);
    tulisHitungan();
    el('latihanTanya').innerHTML = html(soal.tanya);
    el('latihanGambar').innerHTML = soal.gambar ? alat.pizza(soal.gambar.n, soal.gambar.d, '#f59e0b') : '';
    el('latihanUmpan').classList.add('hidden');
    el('latihanOpsi').innerHTML = soal.pilihan.map((p, i) => `
      <button type="button" class="btn-option"><span class="opt-letter">${'ABCD'[i]}</span> <span>${html(p.teks)}</span></button>`).join('');
    el('latihanOpsi').querySelectorAll('.btn-option').forEach((b, i) => {
      b.addEventListener('click', () => jawab(i));
    });
    el('latihanMain').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function jawab(i) {
    const dipilih = soal.pilihan[i];
    const iBenar = soal.pilihan.findIndex((p) => p.benar);
    const tombol = el('latihanOpsi').querySelectorAll('.btn-option');
    tombol.forEach((b) => { b.disabled = true; });
    tombol[iBenar].classList.add('correct');
    jumlahSoal++;

    if (dipilih.benar) {
      jumlahBenar++;
      alat.sfx.correct();
      alat.confetti.burst(30);
    } else {
      tombol[i].classList.add('wrong');
      alat.sfx.wrong();
    }
    tulisHitungan();

    const umpan = el('latihanUmpan');
    umpan.innerHTML = dipilih.benar
      ? `<div class="exp-header correct"><i class="fa-solid fa-circle-check"></i> <span>Hebat! Jawabanmu benar.</span></div>
         <p class="exp-text">${html(soal.jelas)}</p>
         <div class="latihan-tombol"><button type="button" class="btn btn-primary" data-aksi="lanjut">Soal Berikutnya <i class="fa-solid fa-arrow-right"></i></button></div>`
      : `<div class="exp-header wrong"><i class="fa-solid fa-circle-xmark"></i> <span>Belum tepat. Jawaban yang benar: ${html(soal.pilihan[iBenar].teks)}</span></div>
         ${kotakPesan(dipilih.pesan, dipilih.gambar)}
         <p class="exp-text">${html(soal.jelas)}</p>
         ${gambar(soal.gambarJelas)}
         <div class="latihan-tombol">
           <button type="button" class="btn btn-primary" data-aksi="mirip"><i class="fa-solid fa-rotate-right"></i> Coba Soal Mirip</button>
           <button type="button" class="btn btn-outline" data-aksi="lanjut">Soal Lain</button>
         </div>`;
    umpan.querySelector('.latihan-tombol').insertAdjacentHTML('beforebegin', '<button type="button" class="btn-dengar" data-baca="#latihanUmpan" aria-label="Dengarkan"></button>');
    umpan.classList.remove('hidden');
    umpan.querySelectorAll('[data-aksi]').forEach((b) => b.addEventListener('click', () => {
      alat.sfx.click();
      if (b.dataset.aksi === 'mirip') tampilkanSoal(soal.tipe);
      else soalBerikutnya();
    }));
    umpan.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ── Remedial ──
  // Memakai percobaan kuis TERAKHIR di HP ini, supaya banner hilang setelah siswa tuntas.
  function saranRemedial() {
    const siswa = alat.siswa();
    if (siswa.role !== 'siswa') return null;
    const percobaan = Data.percobaanAbsen(siswa.absen);
    const akhir = percobaan[percobaan.length - 1];
    if (!akhir || akhir.nilai >= Data.KKM) return null;
    const salah = TINGKAT.map((t) => akhir.jawaban.filter((j) => !j.benar && t.tujuan.includes(j.tujuan)).length);
    // Kalau sama banyak (atau nilai lama tanpa rincian), mulai dari tingkat yang lebih mudah.
    return { nilai: akhir.nilai, tingkat: salah.indexOf(Math.max(...salah)) };
  }

  function tampilkanBanner() {
    const saran = saranRemedial();
    document.querySelectorAll('.banner-remedial').forEach((wadah) => {
      wadah.innerHTML = saran ? `
        <div class="banner-isi">
          <span class="banner-ikon">💪</span>
          <p><strong>Ayo latihan dulu!</strong> Nilai kuismu ${saran.nilai}. Mulai dari Tingkat ${saran.tingkat + 1}: ${Data.aman(TINGKAT[saran.tingkat].judul)}.</p>
          <button type="button">Mulai Latihan</button>
        </div>` : '';
      if (saran) wadah.querySelector('button').addEventListener('click', () => bukaTingkat(saran.tingkat));
    });
  }

  function bukaTingkat(i) {
    alat.bukaLayar('latihan');
    mulaiTingkat(i);
  }

  function mulai(alatBaru) {
    alat = alatBaru;
    el('btnGantiTingkat').addEventListener('click', () => {
      alat.sfx.click();
      bukaPilihan();
    });
  }

  window.PecahanLatihan = {
    mulai, bukaPilihan, bukaTingkat, tampilkanBanner, kotakPesan, buatSoal, TINGKAT,
    alat: { kpk, nilai, tulis, kocok, cari, pecahanAcak, pec, html, gambar, hitung, bandingBebas, PESAN_POTONGAN }
  };
})();
