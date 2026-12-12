/**
 * Dua aktivitas:
 * 1. Langkah bertahap menjumlahkan/mengurangkan pecahan berpenyebut berbeda (menu Materi, Bab 5).
 * 2. "Urutkan Pecahan" di garis bilangan (game Timbangan Pecahan).
 *
 * Dimuat setelah latihan.js; dinyalakan oleh script.js lewat PecahanAktivitas.mulai(alat).
 */
(function () {
  'use strict';

  const { kpk, nilai, tulis, kocok, cari, pecahanAcak, pec, html, gambar, PESAN_POTONGAN } = window.PecahanLatihan.alat;
  const el = (id) => document.getElementById(id);
  let alat = null; // { sfx, confetti, menang } dari script.js

  // =============================================================
  // 1. LANGKAH PENJUMLAHAN / PENGURANGAN
  // =============================================================
  const CONTOH = [
    { p: [1, 2], q: [1, 3], op: '+' },
    { p: [3, 4], q: [1, 6], op: '−' },
    { p: [1, 4], q: [2, 3], op: '+' },
    { p: [2, 3], q: [1, 2], op: '−' },
    { p: [1, 4], q: [1, 6], op: '+' },
    { p: [5, 6], q: [1, 4], op: '−' }
  ];
  const NAMA_LANGKAH = ['Cari KPK', 'Pecahan senilai', 'Hitung'];

  let nomorContoh = 0;
  let langkah = 0; // 0, 1, 2; 3 = selesai

  function hitungContoh() {
    const c = CONTOH[nomorContoh];
    const k = kpk(c.p[1], c.q[1]);
    const x = (c.p[0] * k) / c.p[1];
    const y = (c.q[0] * k) / c.q[1];
    return { ...c, k, x, y, tambah: c.op === '+', hasil: c.op === '+' ? x + y : x - y };
  }

  function tampilkanLangkah() {
    const c = hitungContoh();
    const ringkasan = [
      `KPK dari ${c.p[1]} dan ${c.q[1]} adalah ${c.k}.`,
      `${tulis(c.p)} = ${c.x}/${c.k} dan ${tulis(c.q)} = ${c.y}/${c.k}.`,
      `${c.x}/${c.k} ${c.op} ${c.y}/${c.k} = ${c.hasil}/${c.k}.`
    ].slice(0, langkah);

    el('langkahWadah').innerHTML = `
      <div class="langkah-soal">${pec(c.p)} <b>${c.op}</b> ${pec(c.q)} <b>=</b> ${langkah === 3 ? pec([c.hasil, c.k]) : '<b>?</b>'}</div>
      <div class="langkah-ingat">📌 <strong>Ingat! Samakan penyebutnya dulu.</strong></div>
      <ol class="langkah-jejak">${NAMA_LANGKAH.map((n, i) => `
        <li class="${i < langkah ? 'selesai' : i === langkah ? 'sekarang' : ''}"><span>${i < langkah ? '✓' : i + 1}</span>${n}</li>`).join('')}</ol>
      ${ringkasan.map((r) => `<p class="langkah-ringkas">✓ ${html(r)}</p>`).join('')}
      <div id="langkahIsi"></div>
      <p class="langkah-pesan" id="langkahPesan" role="status"></p>
      <div class="latihan-tombol" id="langkahTombol"></div>`;

    if (langkah === 3) {
      tampilkanSelesai();
      return;
    }
    el('langkahTombol').innerHTML = '<button type="button" class="btn btn-primary" id="btnLangkahLanjut" disabled>Lanjut <i class="fa-solid fa-arrow-right"></i></button>';
    el('btnLangkahLanjut').addEventListener('click', () => {
      alat.sfx.click();
      langkah++;
      tampilkanLangkah();
    });
    [langkahKpk, langkahSenilai, langkahHitung][langkah](c);
  }

  function beriPesan(teks, benar) {
    el('langkahPesan').className = `langkah-pesan ${benar ? 'benar' : 'salah'}`;
    el('langkahPesan').innerHTML = html(teks);
    if (benar) alat.sfx.correct();
    else alat.sfx.wrong();
  }

  function selesaiLangkah(teks) {
    beriPesan(teks, true);
    el('btnLangkahLanjut').disabled = false;
  }

  // Pilihan jawaban: [{ isi (HTML), benar, pesan }]. Pilihan salah boleh dicoba lagi.
  function pasangPilihan(wadah, pilihan, saatBenar) {
    wadah.innerHTML = '';
    kocok(pilihan).forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'langkah-pilihan';
      b.innerHTML = p.isi;
      b.addEventListener('click', () => {
        if (!p.benar) {
          b.classList.add('salah');
          beriPesan(p.pesan, false);
          return;
        }
        wadah.querySelectorAll('button').forEach((lain) => { lain.disabled = true; });
        b.classList.add('benar');
        saatBenar();
      });
      wadah.appendChild(b);
    });
  }

  // Langkah 1: ketuk KPK di daftar kelipatan.
  function langkahKpk(c) {
    const penyebut = [c.p[1], c.q[1]];
    el('langkahIsi').innerHTML = `
      <p class="langkah-perintah">Ketuk kelipatan yang <b>sama</b> dan <b>paling kecil</b> (KPK).</p>
      ${penyebut.map((d) => `
        <div class="kelipatan">
          <span>Kelipatan ${d}</span>
          <div>${Array.from({ length: (2 * c.k) / d }, (_, i) => `<button type="button" class="langkah-pilihan" data-n="${d * (i + 1)}">${d * (i + 1)}</button>`).join('')}</div>
        </div>`).join('')}`;

    const tombol = el('langkahIsi').querySelectorAll('[data-n]');
    tombol.forEach((b) => b.addEventListener('click', () => {
      const n = Number(b.dataset.n);
      if (n === c.k) {
        tombol.forEach((t) => {
          t.disabled = true;
          t.classList.toggle('benar', Number(t.dataset.n) === c.k);
        });
        selesaiLangkah(`Hebat! ${c.k} ada di kedua daftar dan paling kecil. KPK-nya ${c.k}.`);
        return;
      }
      b.classList.add('salah');
      const bukan = penyebut.find((d) => n % d !== 0);
      beriPesan(bukan
        ? `${n} tidak ada di kelipatan ${bukan}. Cari angka yang ada di kedua daftar.`
        : `${n} memang ada di kedua daftar, tapi masih ada yang lebih kecil.`, false);
    }));
  }

  function balokLangkah(jumlah, kelas) {
    return `<div class="fraction-strip balok">${Array.from({ length: jumlah }, (_, i) => `<span class="bar-cell ${kelas(i)}"></span>`).join('')}</div>`;
  }

  // Langkah 2: potong ulang balok cokelat, lalu pilih pembilang yang baru.
  function langkahSenilai(c) {
    const isi = el('langkahIsi');
    isi.innerHTML = `
      <p class="langkah-perintah">Potong ulang cokelatnya menjadi <b>${c.k}</b> bagian yang sama besar.</p>
      <div class="langkah-dua"></div>`;
    let sisa = 2;

    [[c.p, c.x], [c.q, c.y]].forEach(([[n, d], baru]) => {
      const kali = c.k / d;
      const kartu = document.createElement('div');
      kartu.className = 'potong-kartu';
      kartu.innerHTML = `
        <div class="potong-balok">${balokLangkah(d, (i) => (i < n ? 'active' : ''))}</div>
        <p class="potong-tulis">${pec([n, d])}</p>
        <div class="potong-aksi"><button type="button" class="btn btn-outline">✂️ Potong jadi ${c.k}</button></div>`;
      isi.querySelector('.langkah-dua').appendChild(kartu);

      kartu.querySelector('.btn').addEventListener('click', () => {
        alat.sfx.pop();
        // Garis tebal menandai potongan semula, supaya terlihat luasnya tidak berubah.
        kartu.querySelector('.potong-balok').innerHTML =
          balokLangkah(c.k, (i) => `${i < baru ? 'active' : ''}${(i + 1) % kali === 0 ? ' potongan-lama' : ''}`);
        kartu.querySelector('.potong-tulis').innerHTML = `${pec([n, d])} = ${pec(['?', c.k])}`;
        const pengecoh = n + kali === baru ? baru + 1 : n + kali;
        pasangPilihan(kartu.querySelector('.potong-aksi'), [
          { isi: baru, benar: true },
          { isi: n, pesan: `Penyebutnya dikali ${kali}, jadi pembilangnya juga dikali ${kali}.` },
          { isi: pengecoh, pesan: `Hitung potongan cokelat yang berwarna, atau kalikan ${n} × ${kali}.` }
        ], () => {
          kartu.querySelector('.potong-tulis').innerHTML = `${pec([n, d])} = ${pec([baru, c.k])}`;
          sisa--;
          if (sisa === 0) selesaiLangkah(`Hebat! Sekarang penyebutnya sama-sama ${c.k}.`);
          else beriPesan(`Benar! ${n}/${d} = ${baru}/${c.k}. Kerjakan cokelat yang satu lagi.`, true);
        });
      });
    });
  }

  // Langkah 3: hitung pembilang, penyebut tetap.
  function langkahHitung(c) {
    const { k, x, y, hasil, tambah } = c;
    const kelas = tambah
      ? (i) => (i < x ? 'active' : i < x + y ? 'active kedua' : '')
      : (i) => (i < hasil ? 'active' : i < x ? 'dicoret' : '');
    const belumDiubah = tambah ? c.p[0] + c.q[0] : c.p[0] - c.q[0];
    const ketiga = belumDiubah === hasil || belumDiubah <= 0 ? hasil + 1 : belumDiubah;

    el('langkahIsi').innerHTML = `
      <p class="langkah-perintah">${tambah ? 'Jumlahkan' : 'Kurangkan'} pembilangnya. Penyebutnya <b>tetap ${k}</b>.</p>
      <div class="langkah-soal kecil">${pec([x, k])} <b>${c.op}</b> ${pec([y, k])} <b>= ?</b></div>
      ${balokLangkah(k, kelas)}
      <div class="langkah-opsi"></div>`;
    pasangPilihan(el('langkahIsi').querySelector('.langkah-opsi'), [
      { isi: pec([hasil, k]), benar: true },
      { isi: pec([hasil, 2 * k]), pesan: `Penyebutnya tidak ikut dihitung. Tetap ${k}, ya!` },
      { isi: pec([ketiga, k]), pesan: `Hitung lagi pembilangnya: ${x} ${c.op} ${y}.` }
    ], () => selesaiLangkah(`Hebat! ${x} ${c.op} ${y} = ${hasil}, dan penyebutnya tetap ${k}.`));
  }

  function tampilkanSelesai() {
    alat.confetti.burst(40);
    el('langkahIsi').innerHTML = '<p class="langkah-selesai">🎉 Kamu berhasil!</p>';
    el('langkahTombol').innerHTML = `
      <button type="button" class="btn btn-primary" id="btnContohLain">Contoh Lain <i class="fa-solid fa-rotate-right"></i></button>
      <button type="button" class="btn btn-outline" id="btnKeLatihan">Latihan Tingkat 3</button>`;
    el('btnContohLain').addEventListener('click', () => {
      alat.sfx.click();
      nomorContoh = (nomorContoh + 1) % CONTOH.length;
      langkah = 0;
      tampilkanLangkah();
    });
    el('btnKeLatihan').addEventListener('click', () => window.PecahanLatihan.bukaTingkat(2));
  }

  // =============================================================
  // 2. URUTKAN PECAHAN
  // =============================================================
  const JUMLAH_KARTU = [3, 3, 4, 4, 4]; // per ronde
  const TEPI = 30;        // px, jarak ujung garis bilangan dari tepi papan (sama dengan CSS)
  const Y_GARIS = 120;    // px
  const Y_BAKI = 222;     // px, di bawah ini kartu kembali ke baki
  const TINGGI_KARTU = 64;

  let ronde = 0;
  let skor = 0;
  let rondeBenar = 0;
  let sudahSalah = false;
  let terkunci = false;
  let kartu = [];      // { p, v: posisi 0–1 atau null (di baki), atas, tombol }
  let terpilih = null; // kartu yang diketuk, menunggu garis diketuk

  // Pecahan dipilih cukup berjauhan supaya kartu tidak bertumpuk di layar HP.
  function pecahanRonde(jumlah) {
    return cari(() => {
      const isi = Array.from({ length: jumlah }, () => pecahanAcak([2, 3, 4, 5, 6, 8, 10]));
      const v = isi.map(nilai).sort((a, b) => a - b);
      const jauh = v.every((n, i) => (i < 1 || n - v[i - 1] >= 0.08) && (i < 2 || n - v[i - 2] >= 0.25));
      return jauh && kpk(...isi.map((p) => p[1])) <= 24 ? isi : null;
    });
  }

  function mulaiUrutkan() {
    ronde = 0;
    skor = 0;
    rondeBenar = 0;
    tampilkanRonde();
  }

  function tampilkanRonde() {
    const papan = el('urutPapan');
    papan.querySelectorAll('.kartu-pec').forEach((k) => k.remove());
    sudahSalah = false;
    terkunci = false;
    terpilih = null;
    kartu = pecahanRonde(JUMLAH_KARTU[ronde]).map((p) => ({ p, v: null, atas: true }));
    kartu.forEach((k) => {
      k.tombol = document.createElement('button');
      k.tombol.type = 'button';
      k.tombol.className = 'kartu-pec';
      k.tombol.innerHTML = pec(k.p);
      papan.appendChild(k.tombol);
      pasangGeser(k, papan);
    });
    el('urutUmpan').classList.add('hidden');
    tulisSkor();
    susun();
  }

  function tulisSkor() {
    el('urutRonde').textContent = `${ronde + 1} / ${JUMLAH_KARTU.length}`;
    el('urutSkor').textContent = skor;
    el('urutBenar').textContent = rondeBenar;
  }

  function susun() {
    kartu.forEach((k, i) => {
      const s = k.tombol.style;
      const diBaki = k.v === null;
      s.left = diBaki ? `${((i + 0.5) / kartu.length) * 100}%` : `calc(${TEPI}px + (100% - ${2 * TEPI}px) * ${k.v})`;
      s.top = `${diBaki ? Y_BAKI + 12 : k.atas ? Y_GARIS - 32 - TINGGI_KARTU : Y_GARIS + 32}px`;
      k.tombol.classList.toggle('di-garis', !diBaki);
      k.tombol.classList.toggle('bawah', !diBaki && !k.atas);
      k.tombol.classList.toggle('terpilih', k === terpilih);
    });
    el('btnUrutPeriksa').disabled = terkunci || kartu.some((k) => k.v === null);
  }

  // Taruh kartu di posisi v. Kalau bertumpuk, pindah ke sisi lain garis atau geser sedikit.
  function taruh(k, v, atas) {
    const jarak = (k.tombol.offsetWidth + 4) / (el('urutPapan').clientWidth - 2 * TEPI);
    const bebas = (x, sisi) => kartu.every((l) => l === k || l.v === null || l.atas !== sisi || Math.abs(l.v - x) >= jarak);
    const awal = Math.min(1, Math.max(0, v));
    k.v = awal;
    k.atas = atas;
    for (let geser = 0; geser <= 1; geser += 0.01) {
      for (const x of [awal + geser, awal - geser]) {
        const sisi = [atas, !atas].find((s) => x >= 0 && x <= 1 && bebas(x, s));
        if (sisi !== undefined) {
          k.v = x;
          k.atas = sisi;
          return;
        }
      }
    }
  }

  function taruhDiTitik(k, x, y) {
    if (y > Y_BAKI) k.v = null;
    else taruh(k, (x - TEPI) / (el('urutPapan').clientWidth - 2 * TEPI), y < Y_GARIS);
    terpilih = null;
    alat.sfx.pop();
    susun();
  }

  // Pointer events: satu cara untuk jari di HP, mouse, dan Papan Interaktif (beberapa jari sekaligus).
  function pasangGeser(k, papan) {
    const t = k.tombol;
    let jari = null; // { id, x, y, dx, dy, bergerak }
    let baruDigeser = false; // klik yang muncul setelah menggeser bukan ketukan

    const titik = (e) => {
      const r = papan.getBoundingClientRect();
      return { x: e.clientX - r.left - papan.clientLeft, y: e.clientY - r.top - papan.clientTop };
    };

    t.addEventListener('pointerdown', (e) => {
      if (terkunci || jari || (e.pointerType === 'mouse' && e.button !== 0)) return;
      baruDigeser = false;
      const m = titik(e);
      jari = { id: e.pointerId, ...m, dx: m.x - t.offsetLeft, dy: m.y - (t.offsetTop + TINGGI_KARTU / 2), bergerak: false };
      t.setPointerCapture(e.pointerId);
    });
    t.addEventListener('pointermove', (e) => {
      if (!jari || e.pointerId !== jari.id) return;
      const m = titik(e);
      if (!jari.bergerak && Math.hypot(m.x - jari.x, m.y - jari.y) < 7) return;
      jari.bergerak = true;
      t.classList.add('digeser');
      t.style.left = `${m.x - jari.dx}px`;
      t.style.top = `${m.y - jari.dy - TINGGI_KARTU / 2}px`;
    });
    t.addEventListener('pointerup', (e) => {
      if (!jari || e.pointerId !== jari.id) return;
      const { bergerak, dx, dy } = jari;
      jari = null;
      t.classList.remove('digeser');
      const m = titik(e);
      baruDigeser = bergerak;
      if (bergerak) taruhDiTitik(k, m.x - dx, m.y - dy);
    });
    t.addEventListener('pointercancel', () => {
      jari = null;
      t.classList.remove('digeser');
      susun();
    });
    // Cara lain tanpa menggeser: ketuk kartu, lalu ketuk garis.
    t.addEventListener('click', () => {
      if (terkunci || baruDigeser) return;
      terpilih = terpilih === k ? null : k;
      susun();
    });
    t.addEventListener('keydown', (e) => {
      const arah = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
      if (!arah || terkunci) return;
      e.preventDefault();
      taruh(k, k.v === null ? 0.5 : k.v + arah, k.atas);
      susun();
    });
  }

  function periksa() {
    const urutan = [...kartu].sort((a, b) => a.v - b.v);
    const seharusnya = [...kartu].sort((a, b) => nilai(a.p) - nilai(b.p));
    const benar = urutan.every((k, i) => k === seharusnya[i]);
    terkunci = true;
    terpilih = null;
    urutan.forEach((k, i) => k.tombol.classList.add(k === seharusnya[i] ? 'tepat' : 'keliru'));

    if (benar) {
      rondeBenar++;
      skor += sudahSalah ? 10 : 20;
      alat.sfx.correct();
      alat.confetti.burst(40);
      tulisSkor();
      tunjukkanLetak(seharusnya, sudahSalah ? 'Benar! (+10 Skor)' : 'Hebat! Urutanmu benar. (+20 Skor)', true);
      return;
    }

    alat.sfx.wrong();
    sudahSalah = true;
    susun();

    // Pasangan bersebelahan pertama yang terbalik dipakai sebagai pembanding.
    const i = urutan.findIndex((k, n) => n > 0 && nilai(urutan[n - 1].p) > nilai(k.p));
    const [kiri, kanan] = [urutan[i - 1].p, urutan[i].p];
    const terbalik = urutan.every((k, n) => k === seharusnya[seharusnya.length - 1 - n]);
    const k = kpk(kiri[1], kanan[1]);
    let pesan = `Samakan penyebutnya jadi ${k}: ${tulis(kiri)} = ${(kiri[0] * k) / kiri[1]}/${k} dan ${tulis(kanan)} = ${(kanan[0] * k) / kanan[1]}/${k}.`;
    if (kiri[0] === kanan[0]) pesan = PESAN_POTONGAN;
    else if (terbalik) pesan = 'Kamu mengurutkan dari yang terbesar. Yang terkecil ada di kiri, dekat 0.';

    tampilkanUmpan(false, 'Belum tepat. Kartu merah belum di urutannya.',
      `<div class="pesan-khusus"><p>💡 ${html(pesan)}</p>${gambar({ jenis: 'pizza', isi: [kiri, kanan] })}</div>`,
      [['Coba Lagi', () => {
        terkunci = false;
        bersihkanTanda();
        el('urutUmpan').classList.add('hidden');
        susun();
      }], ['Lihat Jawaban', () => {
        bersihkanTanda();
        tunjukkanLetak(seharusnya, 'Ini urutan yang benar.', false);
      }]]);
  }

  function bersihkanTanda() {
    kartu.forEach((k) => k.tombol.classList.remove('tepat', 'keliru'));
  }

  function tunjukkanLetak(seharusnya, judul, benar) {
    seharusnya.forEach((k, i) => {
      k.v = nilai(k.p);
      k.atas = i % 2 === 0;
    });
    susun();
    const akhir = ronde === JUMLAH_KARTU.length - 1;
    tampilkanUmpan(benar, judul,
      `<p class="exp-text">Kartu sudah pindah ke letak yang tepat. Makin ke kanan, makin besar.</p>
       ${gambar({ jenis: 'balok', isi: seharusnya.map((k) => k.p) })}`,
      [[akhir ? 'Selesai' : 'Soal Berikutnya', () => {
        if (akhir) {
          alat.menang({
            title: 'URUTAN SELESAI! 📏🎉',
            subtitle: 'Kamu sudah mengurutkan semua kartu di garis bilangan!',
            score: skor,
            coins: rondeBenar * 10,
            accuracy: `${rondeBenar}/${JUMLAH_KARTU.length} Benar`,
            onPlayAgain: mulaiUrutkan
          });
          return;
        }
        ronde++;
        tampilkanRonde();
      }]]);
  }

  function tampilkanUmpan(benar, judul, isi, tombol) {
    const umpan = el('urutUmpan');
    umpan.innerHTML = `
      <div class="exp-header ${benar ? 'correct' : 'wrong'}"><i class="fa-solid ${benar ? 'fa-circle-check' : 'fa-lightbulb'}"></i> <span>${judul}</span></div>
      ${isi}
      <div class="latihan-tombol"></div>`;
    tombol.forEach(([teks, aksi], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn ${i ? 'btn-outline' : 'btn-primary'}`;
      b.textContent = teks;
      b.addEventListener('click', () => {
        alat.sfx.click();
        aksi();
      });
      umpan.querySelector('.latihan-tombol').appendChild(b);
    });
    umpan.classList.remove('hidden');
    umpan.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function mulai(alatBaru) {
    alat = alatBaru;
    tampilkanLangkah();
    el('btnUrutPeriksa').addEventListener('click', periksa);
    el('urutPapan').addEventListener('click', (e) => {
      if (!terpilih || e.target.closest('.kartu-pec')) return;
      const r = el('urutPapan').getBoundingClientRect();
      taruhDiTitik(terpilih, e.clientX - r.left, e.clientY - r.top);
    });
  }

  window.PecahanAktivitas = { mulai, mulaiUrutkan };
})();
