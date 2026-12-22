/**
 * Ular Tangga Pecahan — Papan 100 Petak (10x10)
 * Tahap 1: Papan 10x10 zig-zag, tangga, ular semi-transparan, 30 petak soal "?".
 * Tahap 2: Mode A (Layar Bersama / PID) 1-10 pemain, warna & nomor pion, durasi 20/35/60 menit,
 *          bonus finis (+50/+30/+20), podium 3 besar & tabel akhir.
 * Tahap 3: Soal dari soal-pecahan.json (60 soal: 20 per tingkat), acak soal & opsi,
 *          anti-ulang per pemain, pecahan bersusun (termasuk pecahan campuran), +10 skor & maju 3 petak.
 * Tahap 4: Mode B (Turnamen HP) via Firebase Realtime Database — kode 4 angka, main serentak,
 *          titik pemain lain, papan gabungan & peringkat langsung guru, reconnect/reload otomatis.
 */
(function () {
  'use strict';

  const COLS = 10;
  const ROWS = 10;
  const BOARD_SIZE = 100;

  const LADDERS = {
    4: 25,
    13: 46,
    27: 48,
    33: 52,
    42: 63,
    50: 69,
    62: 81,
    74: 92
  };

  const SNAKES = {
    29: 10,
    44: 23,
    57: 38,
    66: 45,
    78: 59,
    87: 68,
    95: 76,
    98: 79
  };

  const QUESTION_SQUARES = new Set([
    2, 6, 9, 12, 16, 19, 22, 26, 31, 35,
    37, 40, 43, 47, 51, 54, 56, 60, 64, 67,
    71, 73, 77, 80, 83, 85, 89, 91, 94, 97
  ]);

  const PLAYER_COLORS = [
    '#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c',
    '#0891b2', '#db2777', '#4f46e5', '#65a30d', '#0f172a'
  ];

  const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const CELL_COLORS = ['cell-blue', 'cell-yellow', 'cell-green', 'cell-orange', 'cell-pink', 'cell-purple'];
  const FINISH_BONUS = [50, 30, 20];
  const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
  const KEY_HP_Q = 'pecahan_ut_hp_q_v1';

  let deps = null; // { sfx, confetti, Level, Data, siswa, updateProfiles, bukaUt }
  let questionBank = null;
  let bankLoading = null;

  let sesi = 0;
  let timerId = null;

  let config = {
    playerCount: 2,
    durationMin: 20,
    hpDurationMin: 20,
    names: []
  };

  let state = {
    mode: 'pid', // 'pid' | 'hp_host' | 'hp_player'
    active: false,
    players: [],
    currentIdx: 0,
    finishCount: 0,
    remainingSec: 20 * 60,
    rolling: false,
    waitingAnswer: false,
    waitingContinue: false,
    gameOver: false
  };

  let hp = {
    code: '',
    uid: '',
    role: '', // 'host' | 'player'
    level: 'mudah',
    durationMin: 20,
    status: '',
    startedAt: 0,
    offsetMs: 0,
    connected: true,
    arenaBuilt: false,
    endingSent: false,
    unsub: null,
    myQueues: { mudah: [], sedang: [], sulit: [] },
    myLastIdx: { mudah: -1, sedang: -1, sulit: -1 },
    localSnapshot: null
  };

  const el = (id) => document.getElementById(id);

  function later(fn, ms) {
    const id = sesi;
    return setTimeout(() => {
      if (id === sesi) fn();
    }, ms);
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ── Format pecahan bersusun (termasuk pecahan campuran, mis. 2 3/4) ──
  function escapeText(str) {
    if (deps && deps.Data && typeof deps.Data.aman === 'function') {
      return deps.Data.aman(str);
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatPecahan(teks) {
    return escapeText(teks).replace(/(?:(\d+)\s+)?(\d+)\/(\d+)/g, (_, bulat, n, d) => {
      const pec = `<span class="pec" role="img" aria-label="${n} per ${d}"><span>${n}</span><span>${d}</span></span>`;
      if (bulat !== undefined) {
        return `<span class="pec-campuran"><span class="pec-bulat">${bulat}</span>${pec}</span>`;
      }
      return pec;
    });
  }

  // ── Simpan / Muat antrean soal HP agar anti-ulang tetap terjaga setelah reload ──
  function saveHpQuestionState() {
    if (!hp.code || !hp.uid) return;
    try {
      localStorage.setItem(`${KEY_HP_Q}_${hp.code}_${hp.uid}`, JSON.stringify({
        queues: hp.myQueues,
        lastIdx: hp.myLastIdx
      }));
    } catch (e) {}
  }

  function loadHpQuestionState() {
    if (!hp.code || !hp.uid) return;
    try {
      const raw = JSON.parse(localStorage.getItem(`${KEY_HP_Q}_${hp.code}_${hp.uid}`));
      if (raw && raw.queues && raw.lastIdx) {
        hp.myQueues = raw.queues;
        hp.myLastIdx = raw.lastIdx;
      }
    } catch (e) {}
  }

  // ── Muat bank soal dari soal-pecahan.json ──
  async function loadQuestionBank() {
    if (Array.isArray(questionBank) && questionBank.length) return questionBank;
    if (bankLoading) return bankLoading;
    bankLoading = fetch('soal-pecahan.json')
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        if (Array.isArray(data) && data.length) {
          questionBank = data;
        }
        return questionBank;
      })
      .catch((e) => {
        console.warn('soal-pecahan.json:', e && e.message);
        return null;
      })
      .finally(() => {
        bankLoading = null;
      });
    return bankLoading;
  }

  function getLevelId() {
    if (state.mode === 'hp_player' || state.mode === 'hp_host') return hp.level || 'mudah';
    return deps && deps.Level ? deps.Level.kini('ut') : 'mudah';
  }

  function pickQuestionForPlayer(player, levelId) {
    const levelList = Array.isArray(questionBank)
      ? questionBank.filter((q) => String(q.tingkat || '').toLowerCase() === levelId)
      : [];

    if (!levelList.length) {
      const fallback = deps && deps.Level ? deps.Level.soalUlarTangga(levelId) : {
        q: 'Berapa hasil dari 1/2 + 1/2?',
        opts: ['1', '1/2', '2/4', '1/4'],
        ans: 0,
        explain: '1/2 + 1/2 = 2/2 = 1.'
      };
      return {
        topik: 'Pecahan',
        tingkat: levelId,
        soal: fallback.q,
        opsi: fallback.opts,
        jawaban: fallback.ans,
        pembahasan: fallback.explain
      };
    }

    if (!player.queues[levelId] || player.queues[levelId].length === 0) {
      const indices = shuffle(levelList.map((_, i) => i));
      const lastIdx = player.lastIdx[levelId];
      if (indices.length > 1 && indices[indices.length - 1] === lastIdx) {
        [indices[0], indices[indices.length - 1]] = [indices[indices.length - 1], indices[0]];
      }
      player.queues[levelId] = indices;
    }

    const chosenIdx = player.queues[levelId].pop();
    player.lastIdx[levelId] = chosenIdx;
    if (state.mode === 'hp_player') {
      hp.myQueues = player.queues;
      hp.myLastIdx = player.lastIdx;
      saveHpQuestionState();
    }

    const raw = levelList[chosenIdx];
    const correctIdx = typeof raw.jawaban === 'number'
      ? raw.jawaban
      : raw.opsi.findIndex((opt) => opt === raw.jawaban);
    const taggedOpts = raw.opsi.map((text, idx) => ({
      text,
      isCorrect: idx === correctIdx
    }));
    const shuffledOpts = shuffle(taggedOpts);

    return {
      topik: raw.topik,
      tingkat: raw.tingkat,
      soal: raw.soal,
      opsi: shuffledOpts.map((o) => o.text),
      jawaban: shuffledOpts.findIndex((o) => o.isCorrect),
      pembahasan: raw.pembahasan
    };
  }

  // ── Koordinat Papan 10x10 Zig-Zag ──
  function squareToGrid(n) {
    const rowFromBottom = Math.floor((n - 1) / COLS);
    const posInRow = (n - 1) % COLS;
    const col = rowFromBottom % 2 === 0 ? posInRow + 1 : COLS - posInRow;
    const row = ROWS - rowFromBottom;
    return { row, col };
  }

  function squarePct(n) {
    const { row, col } = squareToGrid(n);
    return {
      x: (col - 0.5) * (100 / COLS),
      y: (row - 0.5) * (100 / ROWS)
    };
  }

  function squareSVG(n) {
    const pct = squarePct(n);
    return { x: pct.x * 10, y: pct.y * 10 };
  }

  // ── Gambar Papan 100 Petak ──
  function generateBoard() {
    const grid = el('utBoardGrid');
    if (!grid) return;
    grid.innerHTML = '';

    for (let sq = 1; sq <= BOARD_SIZE; sq++) {
      const { row, col } = squareToGrid(sq);
      const cell = document.createElement('div');
      cell.id = `utCell-${sq}`;
      cell.style.gridRow = row;
      cell.style.gridColumn = col;

      const isStart = sq === 1;
      const isFinish = sq === BOARD_SIZE;
      const isQuestion = QUESTION_SQUARES.has(sq);
      const isLadder = sq in LADDERS;
      const isSnake = sq in SNAKES;

      cell.className = 'ut-cell ut-cell-100';
      if (isStart) cell.classList.add('cell-start');
      else if (isFinish) cell.classList.add('cell-finish');
      else if (isQuestion) cell.classList.add('cell-question');
      else cell.classList.add(CELL_COLORS[(sq - 1) % CELL_COLORS.length]);

      if (isLadder) cell.classList.add('cell-ladder-bottom');
      if (isSnake) cell.classList.add('cell-snake-head');

      const num = document.createElement('div');
      num.className = 'ut-cell-100-num';
      num.textContent = sq;
      cell.appendChild(num);

      if (isStart) {
        const mark = document.createElement('div');
        mark.className = 'ut-cell-100-mark';
        mark.textContent = '🏁';
        cell.appendChild(mark);
      } else if (isFinish) {
        const mark = document.createElement('div');
        mark.className = 'ut-cell-100-mark';
        mark.textContent = '🏆';
        cell.appendChild(mark);
      } else if (isQuestion) {
        const mark = document.createElement('div');
        mark.className = 'ut-cell-100-mark';
        mark.textContent = '?';
        cell.appendChild(mark);
      } else if (isLadder) {
        const tag = document.createElement('div');
        tag.className = 'ut-cell-100-tag';
        tag.textContent = `↑${LADDERS[sq]}`;
        cell.appendChild(tag);
      } else if (isSnake) {
        const tag = document.createElement('div');
        tag.className = 'ut-cell-100-tag';
        tag.textContent = `↓${SNAKES[sq]}`;
        cell.appendChild(tag);
      }

      grid.appendChild(cell);
    }
  }

  // ── Gambar Ular & Tangga SVG (viewBox 0..1000, semi-transparan) ──
  function drawSVGOverlay() {
    const svg = el('utSvgOverlay');
    if (!svg) return;
    const ns = 'http://www.w3.org/2000/svg';
    svg.innerHTML = '';

    Object.entries(LADDERS).forEach(([botStr, topStr]) => {
      const from = squareSVG(Number(botStr));
      const to = squareSVG(Number(topStr));
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 13;
      const ny = (dx / len) * 13;

      [-1, 1].forEach((sign) => {
        const rail = document.createElementNS(ns, 'line');
        rail.setAttribute('x1', from.x + sign * nx);
        rail.setAttribute('y1', from.y + sign * ny);
        rail.setAttribute('x2', to.x + sign * nx);
        rail.setAttribute('y2', to.y + sign * ny);
        rail.setAttribute('stroke', '#92400e');
        rail.setAttribute('stroke-width', '7');
        rail.setAttribute('stroke-linecap', 'round');
        svg.appendChild(rail);
      });

      const rungs = Math.max(4, Math.floor(len / 34));
      for (let r = 1; r <= rungs; r++) {
        const t = r / (rungs + 1);
        const cx = from.x + dx * t;
        const cy = from.y + dy * t;
        const rung = document.createElementNS(ns, 'line');
        rung.setAttribute('x1', cx + nx);
        rung.setAttribute('y1', cy + ny);
        rung.setAttribute('x2', cx - nx);
        rung.setAttribute('y2', cy - ny);
        rung.setAttribute('stroke', '#d97706');
        rung.setAttribute('stroke-width', '5');
        rung.setAttribute('stroke-linecap', 'round');
        svg.appendChild(rung);
      }
    });

    const snakeColors = ['#ef4444', '#7c3aed', '#0284c7', '#16a34a', '#db2777', '#ea580c', '#0f766e', '#9333ea'];
    Object.entries(SNAKES).forEach(([headStr, tailStr], idx) => {
      const from = squareSVG(Number(headStr));
      const to = squareSVG(Number(tailStr));
      const color = snakeColors[idx % snakeColors.length];
      const swing = (idx % 2 === 0 ? 1 : -1) * 70;
      const cp1x = from.x + (to.x - from.x) * 0.25 + swing;
      const cp1y = from.y + (to.y - from.y) * 0.25;
      const cp2x = from.x + (to.x - from.x) * 0.75 - swing;
      const cp2y = from.y + (to.y - from.y) * 0.75;
      const d = `M ${from.x} ${from.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${to.x} ${to.y}`;

      const body = document.createElementNS(ns, 'path');
      body.setAttribute('d', d);
      body.setAttribute('fill', 'none');
      body.setAttribute('stroke', color);
      body.setAttribute('stroke-width', '15');
      body.setAttribute('stroke-linecap', 'round');
      svg.appendChild(body);

      const stripe = document.createElementNS(ns, 'path');
      stripe.setAttribute('d', d);
      stripe.setAttribute('fill', 'none');
      stripe.setAttribute('stroke', '#ffffff');
      stripe.setAttribute('stroke-width', '6');
      stripe.setAttribute('stroke-linecap', 'round');
      stripe.setAttribute('stroke-dasharray', '10 14');
      svg.appendChild(stripe);

      const head = document.createElementNS(ns, 'circle');
      head.setAttribute('cx', from.x);
      head.setAttribute('cy', from.y);
      head.setAttribute('r', '18');
      head.setAttribute('fill', color);
      svg.appendChild(head);

      [-6, 6].forEach((ox) => {
        const eye = document.createElementNS(ns, 'circle');
        eye.setAttribute('cx', from.x + ox);
        eye.setAttribute('cy', from.y - 4);
        eye.setAttribute('r', '4');
        eye.setAttribute('fill', '#ffffff');
        svg.appendChild(eye);

        const pupil = document.createElementNS(ns, 'circle');
        pupil.setAttribute('cx', from.x + ox);
        pupil.setAttribute('cy', from.y - 4);
        pupil.setAttribute('r', '2');
        pupil.setAttribute('fill', '#0f172a');
        svg.appendChild(pupil);
      });

      const tail = document.createElementNS(ns, 'circle');
      tail.setAttribute('cx', to.x);
      tail.setAttribute('cy', to.y);
      tail.setAttribute('r', '7');
      tail.setAttribute('fill', color);
      svg.appendChild(tail);
    });
  }

  // ── Render Pion (tersusun berjajar di petak yang sama; di HP siswa pemain lain berupa titik berwarna) ──
  function getActivePlayer() {
    if (state.mode === 'hp_player') {
      return state.players.find((p) => p.uid === hp.uid) || state.players[0];
    }
    return state.players[state.currentIdx];
  }

  function renderTokens() {
    const layer = el('utTokensLayer');
    if (!layer) return;

    const groups = new Map();
    state.players.forEach((p) => {
      if (p.pos < 1) return;
      const sq = Math.min(p.pos, BOARD_SIZE);
      if (!groups.has(sq)) groups.set(sq, []);
      groups.get(sq).push(p);
    });

    const boardEl = el('utBoardContainer');
    const boardW = (boardEl && boardEl.clientWidth) || 400;
    const cellPx = boardW / COLS;

    const validKeys = new Set();
    state.players.forEach((p) => {
      const key = String(p.uid || p.id);
      validKeys.add(key);
      const isOtherInHp = state.mode === 'hp_player' && p.uid !== hp.uid;
      let node = layer.querySelector(`[data-pkey="${key}"]`);
      if (node && ((isOtherInHp && !node.classList.contains('ut-other-dot')) || (!isOtherInHp && !node.classList.contains('ut-token')))) {
        node.remove();
        node = null;
      }
      if (!node) {
        node = document.createElement('div');
        node.className = isOtherInHp ? 'ut-other-dot' : 'ut-token';
        node.dataset.pkey = key;
        node.style.background = p.color;
        if (!isOtherInHp) node.textContent = String(p.id);
        node.title = p.name;
        layer.appendChild(node);
      }
      node.style.display = p.pos >= 1 ? 'flex' : 'none';
      if (!isOtherInHp) {
        const isHighlighted = state.mode === 'hp_player'
          ? p.uid === hp.uid
          : (state.active && !state.gameOver && state.players[state.currentIdx]?.id === p.id);
        node.classList.toggle('active-turn', isHighlighted);
        node.classList.toggle('finished', !!p.finished);
      }
    });

    // Hapus pion lama yang sudah tidak ada
    [...layer.children].forEach((ch) => {
      if (!validKeys.has(ch.dataset.pkey)) ch.remove();
    });

    groups.forEach((members, sq) => {
      const center = squarePct(sq);
      const count = members.length;
      const cols = count === 1 ? 1 : count <= 4 ? 2 : count <= 6 ? 3 : 4;
      const rows = Math.ceil(count / cols);
      const spreadX = 10 / (cols + 0.4);
      const spreadY = 10 / (rows + 0.4);

      members.forEach((player, i) => {
        const key = String(player.uid || player.id);
        const node = layer.querySelector(`[data-pkey="${key}"]`);
        if (!node) return;
        const isDot = node.classList.contains('ut-other-dot');
        const sizeRatio = isDot
          ? (count <= 4 ? 0.28 : 0.22)
          : (count === 1 ? 0.56 : count <= 4 ? 0.38 : count <= 6 ? 0.3 : 0.25);
        const px = Math.max(isDot ? 8 : 13, Math.round(cellPx * sizeRatio));
        const fontPx = Math.max(9, Math.round(px * 0.58));

        const c = i % cols;
        const r = Math.floor(i / cols);
        const offsetX = (c - (cols - 1) / 2) * spreadX;
        const offsetY = (r - (rows - 1) / 2) * spreadY;

        node.style.left = `${center.x + offsetX}%`;
        node.style.top = `${center.y + offsetY}%`;
        node.style.width = `${px}px`;
        node.style.height = `${px}px`;
        if (!isDot) node.style.fontSize = `${fontPx}px`;
      });
    });

    document.querySelectorAll('.ut-cell-100.cell-active').forEach((c) => c.classList.remove('cell-active'));
    const cur = getActivePlayer();
    if (cur && cur.pos >= 1 && state.mode !== 'hp_host') {
      const cell = el(`utCell-${Math.min(cur.pos, BOARD_SIZE)}`);
      if (cell) cell.classList.add('cell-active');
    }
  }

  // ── Log & Status ──
  function addLog(msg, type = 'log-move') {
    const log = el('utEventLog');
    if (!log) return;
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.textContent = msg;
    log.insertBefore(entry, log.firstChild);
    while (log.children.length > 40) log.removeChild(log.lastChild);
  }

  function setStatus(icon, htmlMsg, type = '') {
    const box = el('utStatusBox');
    const ic = el('utStatusIcon');
    const msg = el('utStatusMsg');
    if (box) box.className = 'ut-status-box' + (type ? ` status-${type}` : '');
    if (ic) ic.textContent = icon;
    if (msg) msg.innerHTML = htmlMsg;
  }

  // ── HUD, Timer, & Peringkat Langsung ──
  function formatClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function updateTimerDisplay() {
    const chip = el('utTimerChip');
    const val = el('utTimerValue');
    if (val) val.textContent = formatClock(state.remainingSec);
    if (chip) chip.classList.toggle('low', state.remainingSec <= 60);
  }

  function rankPlayers(list = state.players) {
    return [...list].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.pos !== a.pos) return b.pos - a.pos;
      const fa = a.finishOrder || 999;
      const fb = b.finishOrder || 999;
      if (fa !== fb) return fa - fb;
      return b.correct - a.correct;
    });
  }

  function updateHUD() {
    const banner = el('utTurnBanner');
    const badge = el('utTurnBadge');
    const label = el('utTurnLabel');
    const sub = el('utTurnSub');

    if (state.mode === 'hp_host') {
      if (banner) banner.style.borderColor = '#1d4ed8';
      if (badge) {
        badge.textContent = '📡';
        badge.style.background = '#1d4ed8';
      }
      if (label) label.textContent = `Turnamen Kode ${hp.code}`;
      if (sub) {
        const finCount = state.players.filter((p) => p.finished).length;
        sub.textContent = `${state.players.length} siswa bermain serentak • ${finCount} finis`;
      }
    } else {
      const cur = getActivePlayer();
      if (cur) {
        if (badge) {
          badge.textContent = String(cur.id);
          badge.style.background = cur.color;
        }
        if (banner) banner.style.borderColor = cur.color;
        if (label) {
          label.textContent = state.mode === 'hp_player'
            ? `${cur.name} (Pion #${cur.id})`
            : `Giliran: ${cur.name}`;
        }
        if (sub) {
          const posText = cur.pos === 0 ? 'START' : (cur.pos >= BOARD_SIZE ? 'FINIS (100)' : `Petak ${cur.pos}`);
          sub.textContent = `Posisi: ${posText} • Skor: ${cur.score}`;
        }
      }
    }

    const list = el('utPlayersList');
    if (list) {
      const rows = (state.mode === 'pid' ? state.players : rankPlayers());
      list.innerHTML = rows.map((p, idx) => {
        const isCurrent = state.mode === 'pid'
          ? (!state.gameOver && state.players[state.currentIdx]?.id === p.id)
          : (state.mode === 'hp_player' && p.uid === hp.uid);
        const posStr = p.finished
          ? `🏁 #${p.finishOrder}`
          : (p.pos === 0 ? 'START' : `Pt ${p.pos}`);
        const rankPrefix = state.mode === 'pid' ? '' : `<strong>#${idx + 1}</strong> `;
        return `<div class="ut-player-row${isCurrent ? ' is-current' : ''}${p.finished ? ' is-finished' : ''}">
          ${rankPrefix}<span class="ut-pr-badge" style="background:${p.color}">${p.id}</span>
          <span class="ut-pr-name">${escapeText(p.name)}</span>
          <span class="ut-pr-meta">${posStr} • ${p.score}pt</span>
        </div>`;
      }).join('');
    }
    updateTimerDisplay();
  }

  // ── Setup Layar Pilihan Mode ──
  function renderPlayerInputs() {
    const wrap = el('utPlayerInputs');
    if (!wrap) return;
    wrap.querySelectorAll('.ut-player-name-input').forEach((inp) => {
      config.names[Number(inp.dataset.idx)] = inp.value;
    });

    const user = deps && deps.siswa ? deps.siswa() : null;
    wrap.innerHTML = '';
    for (let i = 0; i < config.playerCount; i++) {
      const defaultName = (i === 0 && config.playerCount === 1 && user && user.role === 'siswa' && user.nama)
        ? user.nama
        : `Pemain ${i + 1}`;
      const val = (config.names[i] && config.names[i].trim()) ? config.names[i] : defaultName;

      const row = document.createElement('div');
      row.className = 'ut-player-input-row';
      row.innerHTML = `
        <span class="ut-pion-dot-preview" style="background:${PLAYER_COLORS[i]}">${i + 1}</span>
        <input type="text" class="ut-player-name-input" data-idx="${i}" maxlength="20"
               placeholder="Nama Pemain ${i + 1}" value="${escapeText(val)}"
               aria-label="Nama Pemain ${i + 1}">`;
      wrap.appendChild(row);
    }
  }

  function renderSetupScreen() {
    const countRow = el('utPlayerCountPills');
    if (countRow) {
      countRow.innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `
        <button type="button" class="ut-count-btn${n === config.playerCount ? ' active' : ''}"
                data-count="${n}" aria-pressed="${n === config.playerCount}">${n}</button>
      `).join('');
      countRow.querySelectorAll('.ut-count-btn').forEach((b) => {
        b.addEventListener('click', () => {
          deps.sfx.click();
          config.playerCount = Number(b.dataset.count);
          renderSetupScreen();
        });
      });
    }

    const durHtml = (activeMin) => [20, 35, 60].map((m) => `
      <button type="button" class="ut-durasi-btn${m === activeMin ? ' active' : ''}"
              data-min="${m}" aria-pressed="${m === activeMin}">${m} Menit</button>
    `).join('');

    const durRow = el('utDurationPills');
    if (durRow) {
      durRow.innerHTML = durHtml(config.durationMin);
      durRow.querySelectorAll('.ut-durasi-btn').forEach((b) => {
        b.addEventListener('click', () => {
          deps.sfx.click();
          config.durationMin = Number(b.dataset.min);
          renderSetupScreen();
        });
      });
    }

    const hpDurRow = el('utHpDurationPills');
    if (hpDurRow) {
      hpDurRow.innerHTML = durHtml(config.hpDurationMin);
      hpDurRow.querySelectorAll('.ut-durasi-btn').forEach((b) => {
        b.addEventListener('click', () => {
          deps.sfx.click();
          config.hpDurationMin = Number(b.dataset.min);
          renderSetupScreen();
        });
      });
    }

    const nickInput = el('utJoinNameInput');
    const user = deps && deps.siswa ? deps.siswa() : null;
    if (nickInput && !nickInput.value && user && user.role === 'siswa' && user.nama) {
      nickInput.value = user.nama.slice(0, 20);
    }

    // Resume banner jika ada sesi turnamen lokal
    const banner = el('utResumeBanner');
    const resumeText = el('utResumeText');
    const saved = window.PecahanTurnamen ? window.PecahanTurnamen.bacaSesiLokal() : null;
    if (banner) {
      banner.classList.toggle('hidden', !saved);
      if (saved && resumeText) {
        resumeText.textContent = `Ruangan ${saved.code}${saved.name ? ` • ${saved.name}` : ' (Guru)'}`;
      }
    }

    setHpAlert('');
    renderPlayerInputs();
  }

  function setHpAlert(msg) {
    const box = el('utHpAlert');
    if (!box) return;
    box.textContent = msg || '';
    box.classList.toggle('hidden', !msg);
  }

  function stopGameTimers() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function closeAllModals() {
    const qm = el('utQuestionModal');
    const em = el('utEventModal');
    const wm = el('utWinScreen');
    if (qm) qm.style.display = 'none';
    if (em) em.style.display = 'none';
    if (wm) wm.style.display = 'none';
  }

  function showOnlySection(sectionId) {
    ['utSetupScreen', 'utRoomLobby', 'utArenaScreen'].forEach((id) => {
      const node = el(id);
      if (node) node.classList.toggle('hidden', id !== sectionId);
    });
  }

  function cleanupTournamentListeners() {
    if (window.PecahanTurnamen) window.PecahanTurnamen.lepasRuangan();
    hp.arenaBuilt = false;
  }

  function showSetupView() {
    stopGameTimers();
    cleanupTournamentListeners();
    sesi++;
    state.active = false;
    state.mode = 'pid';
    closeAllModals();
    showOnlySection('utSetupScreen');
    renderSetupScreen();
  }

  // ── Mode A: Mulai Permainan Layar Bersama (PID) ──
  function startPIDGame() {
    sesi++;
    stopGameTimers();
    cleanupTournamentListeners();
    closeAllModals();

    const inputs = document.querySelectorAll('#utPlayerInputs .ut-player-name-input');
    const players = [];
    for (let i = 0; i < config.playerCount; i++) {
      const rawName = inputs[i] ? inputs[i].value.trim() : (config.names[i] || '').trim();
      const name = rawName || `Pemain ${i + 1}`;
      config.names[i] = name;
      players.push({
        id: i + 1,
        uid: String(i + 1),
        name,
        color: PLAYER_COLORS[i],
        pos: 0,
        score: 0,
        correct: 0,
        wrong: 0,
        finished: false,
        finishOrder: 0,
        queues: { mudah: [], sedang: [], sulit: [] },
        lastIdx: { mudah: -1, sedang: -1, sulit: -1 }
      });
    }

    state = {
      mode: 'pid',
      active: true,
      players,
      currentIdx: 0,
      finishCount: 0,
      remainingSec: config.durationMin * 60,
      rolling: false,
      waitingAnswer: false,
      waitingContinue: false,
      gameOver: false
    };

    showOnlySection('utArenaScreen');
    el('utArenaConnBar')?.classList.add('hidden');
    el('utDiceRow')?.classList.remove('hidden');
    el('utEventLog')?.classList.remove('hidden');
    el('btnUtChangeSetup')?.classList.remove('hidden');
    const finBtn = el('btnUtFinishNow');
    if (finBtn) {
      finBtn.classList.remove('hidden');
      finBtn.innerHTML = '<i class="fa-solid fa-flag-checkered"></i> Selesai';
    }
    const listTitle = document.querySelector('#gameViewUlarTangga .ut-players-head span');
    if (listTitle) listTitle.textContent = '👥 Daftar Pemain';

    const layer = el('utTokensLayer');
    if (layer) layer.innerHTML = '';

    generateBoard();
    setTimeout(() => {
      drawSVGOverlay();
      renderTokens();
    }, 40);

    const diceEmoji = el('utDiceFace')?.querySelector('.dice-emoji');
    const diceVal = el('utDiceValue');
    if (diceEmoji) diceEmoji.textContent = '🎲';
    if (diceVal) diceVal.textContent = '-';

    const log = el('utEventLog');
    if (log) {
      log.innerHTML = `<div class="log-entry log-start">🎬 Mode Layar Bersama dimulai (${players.length} pemain, ${config.durationMin} menit)!</div>`;
    }

    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = false;

    updateHUD();
    setStatus('🎲', `<strong>Giliran ${escapeText(players[0].name)}!</strong> Tekan <strong>LEMPAR DADU</strong>.`);
    loadQuestionBank();

    const activeSesi = sesi;
    timerId = setInterval(() => {
      if (activeSesi !== sesi || state.gameOver) {
        stopGameTimers();
        return;
      }
      state.remainingSec--;
      updateTimerDisplay();
      if (state.remainingSec <= 0) {
        endGame('timeout');
      }
    }, 1000);
  }

  // ── Mode B: Turnamen HP (Ruang Tunggu, Arena Sinkron, Reconnect) ──
  function waitTurnamenReady() {
    if (window.PecahanTurnamen) return Promise.resolve(window.PecahanTurnamen);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Modul Turnamen HP belum termuat.')), 8000);
      window.addEventListener('pecahan:turnamen-siap', () => {
        clearTimeout(t);
        resolve(window.PecahanTurnamen);
      }, { once: true });
    });
  }

  function updateConnIndicators(connected) {
    hp.connected = connected;
    [el('utLobbyConnPill'), el('utArenaConnPill')].forEach((pill) => {
      if (!pill) return;
      pill.textContent = connected ? '🟢 Terhubung' : '🟠 Menyambung ulang...';
      pill.classList.toggle('offline', !connected);
    });
  }

  function syncPlayerProgress(player) {
    if (state.mode !== 'hp_player' || !hp.code || !hp.uid || !window.PecahanTurnamen) return;
    const patch = {
      pos: player.pos,
      score: player.score,
      correct: player.correct,
      wrong: player.wrong,
      finished: !!player.finished,
      finishOrder: player.finishOrder || 0
    };
    hp.localSnapshot = { ...patch };
    window.PecahanTurnamen.kirimProgres(hp.code, hp.uid, patch).catch(() => {});
  }

  function enterRoomSession({ role, code, uid, room }) {
    sesi++;
    stopGameTimers();
    closeAllModals();

    const meta = (room && room.meta) || {};
    hp.code = code;
    hp.uid = uid;
    hp.role = role;
    hp.level = meta.level || getLevelId();
    hp.durationMin = Number(meta.durationMin) || 20;
    hp.status = meta.status || 'waiting';
    hp.startedAt = Number(meta.startedAt) || 0;
    hp.arenaBuilt = false;
    hp.endingSent = false;
    hp.localSnapshot = null;

    if (role === 'player') {
      loadHpQuestionState();
    }

    loadQuestionBank();
    renderTournamentFromRoom(room);

    window.PecahanTurnamen.dengarkanRuangan(code, {
      onRoom: (latest) => {
        if (!latest) {
          showSetupView();
          setHpAlert('Ruangan sudah ditutup.');
          return;
        }
        renderTournamentFromRoom(latest);
      },
      onConn: (connected) => {
        const wasOffline = !hp.connected;
        updateConnIndicators(connected);
        if (connected && wasOffline && state.mode === 'hp_player' && hp.localSnapshot) {
          window.PecahanTurnamen.kirimProgres(hp.code, hp.uid, hp.localSnapshot).catch(() => {});
        }
      },
      onOffset: (offset) => {
        hp.offsetMs = offset;
      },
      onError: (err) => {
        console.error('[Turnamen] Listener ruangan error:', err);
        setStatus('⚠️', `Gangguan sinkronisasi: ${escapeText((err && (err.message || err.code)) || 'tidak diketahui')}`, 'snake');
      }
    });
  }

  function renderTournamentLobby(meta, playerList) {
    showOnlySection('utRoomLobby');
    const isHost = hp.role === 'host';
    el('utLobbyCode').textContent = meta.code || hp.code;
    el('utLobbyLevelPill').textContent = `Tingkat: ${hp.level[0].toUpperCase() + hp.level.slice(1)}`;
    el('utLobbyDurationPill').textContent = `Durasi: ${hp.durationMin} Menit`;
    el('utLobbyCount').textContent = String(playerList.length);

    const roleTitle = el('utLobbyRoleTitle');
    const sub = el('utLobbySub');
    const startBtn = el('btnUtHostStart');
    const myBadge = el('utLobbyMyBadge');

    if (isHost) {
      if (roleTitle) roleTitle.textContent = 'Bagikan Kode ke Siswa';
      if (sub) sub.textContent = 'Tekan MULAI TURNAMEN setelah semua siswa masuk (1–10 orang).';
      if (startBtn) {
        startBtn.classList.remove('hidden');
        startBtn.disabled = playerList.length === 0;
      }
      if (myBadge) myBadge.textContent = 'Layar Guru (PID)';
    } else {
      const me = playerList.find((p) => p.uid === hp.uid);
      if (roleTitle) roleTitle.textContent = 'Berhasil Masuk Ruangan!';
      if (sub) sub.textContent = 'Tunggu guru menekan tombol Mulai di layar depan kelas.';
      if (startBtn) startBtn.classList.add('hidden');
      if (myBadge) myBadge.textContent = me ? `Pion #${me.id} • ${me.name}` : '';
    }

    const grid = el('utLobbyPlayersGrid');
    if (grid) {
      if (!playerList.length) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:12px;">Belum ada siswa yang masuk...</div>';
      } else {
        grid.innerHTML = playerList.map((p) => `
          <div class="ut-player-row${p.uid === hp.uid ? ' is-current' : ''}">
            <span class="ut-pr-badge" style="background:${p.color}">${p.id}</span>
            <span class="ut-pr-name">${escapeText(p.name)}</span>
          </div>
        `).join('');
      }
    }
  }

  function startTournamentTimerLoop() {
    stopGameTimers();
    const activeSesi = sesi;
    const tick = () => {
      if (activeSesi !== sesi || state.gameOver || !hp.startedAt) return;
      const elapsedSec = Math.max(0, Math.floor((Date.now() + hp.offsetMs - hp.startedAt) / 1000));
      state.remainingSec = Math.max(0, hp.durationMin * 60 - elapsedSec);
      updateTimerDisplay();
      if (state.remainingSec <= 0 && hp.role === 'host' && !hp.endingSent) {
        hp.endingSent = true;
        window.PecahanTurnamen.akhiriRuangan(hp.code).catch(() => { hp.endingSent = false; });
      }
    };
    tick();
    timerId = setInterval(tick, 1000);
  }

  function setupTournamentArena(meta, playerList) {
    const isHost = hp.role === 'host';
    state.mode = isHost ? 'hp_host' : 'hp_player';
    state.active = true;
    state.gameOver = false;
    state.rolling = false;
    state.waitingAnswer = false;
    state.waitingContinue = false;
    state.remainingSec = hp.durationMin * 60;
    state.players = playerList.map((p) => ({
      ...p,
      queues: p.uid === hp.uid ? hp.myQueues : { mudah: [], sedang: [], sulit: [] },
      lastIdx: p.uid === hp.uid ? hp.myLastIdx : { mudah: -1, sedang: -1, sulit: -1 }
    }));

    showOnlySection('utArenaScreen');
    el('utArenaConnBar')?.classList.remove('hidden');
    const roomTag = el('utArenaRoomTag');
    if (roomTag) {
      roomTag.textContent = `${isHost ? 'Layar Guru' : 'Turnamen HP'} • Kode ${hp.code}`;
    }

    el('utDiceRow')?.classList.toggle('hidden', isHost);
    el('utEventLog')?.classList.toggle('hidden', isHost);
    el('btnUtChangeSetup')?.classList.add('hidden');

    const finBtn = el('btnUtFinishNow');
    if (finBtn) {
      finBtn.classList.remove('hidden');
      finBtn.innerHTML = isHost
        ? '<i class="fa-solid fa-flag-checkered"></i> Akhiri Turnamen'
        : '<i class="fa-solid fa-door-open"></i> Keluar';
    }

    const listTitle = document.querySelector('#gameViewUlarTangga .ut-players-head span');
    if (listTitle) listTitle.textContent = '🏆 Peringkat Langsung';

    const layer = el('utTokensLayer');
    if (layer) layer.innerHTML = '';

    generateBoard();
    setTimeout(() => {
      drawSVGOverlay();
      renderTokens();
    }, 40);

    const diceEmoji = el('utDiceFace')?.querySelector('.dice-emoji');
    const diceVal = el('utDiceValue');
    if (diceEmoji) diceEmoji.textContent = '🎲';
    if (diceVal) diceVal.textContent = '-';

    const me = getActivePlayer();
    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = isHost || !me || me.finished;

    if (isHost) {
      setStatus('📡', `<strong>Turnamen Berlangsung!</strong> Pantau posisi &amp; peringkat langsung siswa.`);
    } else if (me && me.finished) {
      setStatus('🏁', `<strong>Kamu sudah finis (#${me.finishOrder})!</strong> Menunggu teman lain selesai.`);
    } else {
      setStatus('🎲', `<strong>Ayo main serentak!</strong> Tekan <strong>LEMPAR DADU</strong> tanpa menunggu giliran!`);
    }

    const log = el('utEventLog');
    if (log && !isHost) {
      log.innerHTML = me && me.pos > 0
        ? `<div class="log-entry log-start">🔄 Tersambung kembali di petak ${me.pos} (skor ${me.score}).</div>`
        : `<div class="log-entry log-start">🚀 Turnamen dimulai! Mainkan secepat &amp; seteliti mungkin!</div>`;
    }

    hp.arenaBuilt = true;
    startTournamentTimerLoop();
    updateHUD();
  }

  function renderTournamentFromRoom(room) {
    if (!room || !room.meta) return;
    const meta = room.meta;
    hp.level = meta.level || hp.level;
    hp.durationMin = Number(meta.durationMin) || hp.durationMin;
    hp.startedAt = Number(meta.startedAt) || hp.startedAt;
    hp.status = meta.status;

    const rawPlayers = room.players || {};
    const playerList = Object.entries(rawPlayers)
      .map(([uid, p]) => ({ ...p, uid }))
      .sort((a, b) => Number(a.id) - Number(b.id));

    if (meta.status === 'waiting') {
      renderTournamentLobby(meta, playerList);
      return;
    }

    if (meta.status === 'playing') {
      if (!hp.arenaBuilt) {
        setupTournamentArena(meta, playerList);
      } else {
        // Perbarui posisi & skor pemain lain dari Firebase; state pemain lokal sendiri tetap otoritatif di perangkatnya
        state.players = playerList.map((remote) => {
          if (state.mode === 'hp_player' && remote.uid === hp.uid) {
            const localMe = state.players.find((p) => p.uid === hp.uid);
            if (localMe) return localMe;
          }
          return remote;
        });
        renderTokens();
        updateHUD();
      }

      if (hp.role === 'host' && playerList.length > 0 && playerList.every((p) => p.finished) && !hp.endingSent) {
        hp.endingSent = true;
        later(() => {
          window.PecahanTurnamen.akhiriRuangan(hp.code).catch(() => { hp.endingSent = false; });
        }, 700);
      }
      return;
    }

    if (meta.status === 'finished') {
      if (!hp.arenaBuilt) setupTournamentArena(meta, playerList);
      else {
        state.players = playerList;
        renderTokens();
        updateHUD();
      }
      window.PecahanTurnamen.hapusSesiLokal();
      endGame('tournament_finished');
    }
  }

  // ── Gerak Pion Bertahap ──
  function movePlayerStepByStep(player, targetSq, done) {
    const clampedTarget = Math.min(targetSq, BOARD_SIZE);
    let current = player.pos;

    const step = () => {
      if (current >= clampedTarget) {
        player.pos = clampedTarget;
        renderTokens();
        updateHUD();
        later(done, 220);
        return;
      }
      current++;
      player.pos = current;
      renderTokens();
      updateHUD();
      deps.sfx.click();
      later(step, 185);
    };
    step();
  }

  function jumpPlayerTo(player, targetSq, done) {
    player.pos = Math.min(targetSq, BOARD_SIZE);
    renderTokens();
    updateHUD();
    later(done, 320);
  }

  // ── Modal Event Tangga / Ular ──
  function showEventModal(type, player, fromSq, toSq, callback) {
    const modal = el('utEventModal');
    const card = el('utEventModalCard');
    const emoji = el('utEventModalEmoji');
    const title = el('utEventModalTitle');
    const msg = el('utEventModalMsg');
    const btn = el('btnContinueAfterEvent');

    if (!modal) { callback(); return; }
    state.waitingContinue = true;
    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = true;

    if (card) card.className = `ut-event-modal-card event-${type}`;
    if (type === 'snake') {
      if (emoji) emoji.textContent = '🐍';
      if (title) title.textContent = `${player.name} Kena Ular!`;
      if (msg) msg.textContent = `Ada ular di petak ${fromSq}. Turun ke petak ${toSq}!`;
      deps.sfx.wrong();
      setStatus('🐍', `<strong>${escapeText(player.name)}</strong> turun dari petak ${fromSq} ke ${toSq}.`, 'snake');
    } else {
      if (emoji) emoji.textContent = '🪜';
      if (title) title.textContent = `${player.name} Naik Tangga!`;
      if (msg) msg.textContent = `Hore! Ada tangga di petak ${fromSq}. Naik ke petak ${toSq}!`;
      deps.sfx.correct();
      deps.confetti.burst(25);
      setStatus('🪜', `<strong>${escapeText(player.name)}</strong> naik tangga dari petak ${fromSq} ke ${toSq}!`, 'ladder');
    }

    modal.style.display = 'flex';
    btn.onclick = () => {
      deps.sfx.click();
      modal.style.display = 'none';
      state.waitingContinue = false;
      callback();
    };
  }

  // ── Modal Soal Pecahan (Stage 3) ──
  async function showQuestionModal(player, sq) {
    const modal = el('utQuestionModal');
    if (!modal) { nextTurn(); return; }

    state.waitingAnswer = true;
    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = true;

    await Promise.race([
      loadQuestionBank(),
      new Promise((r) => setTimeout(r, 1500))
    ]);
    if (!state.active || state.gameOver) return;

    const levelId = getLevelId();
    const q = pickQuestionForPlayer(player, levelId);

    const sqNumEl = el('utSqNum');
    const topicEl = el('utQuestionTopic');
    const qTextEl = el('utQuestionText');
    const qVisEl = el('utQuestionVisual');
    const optsEl = el('utOptionsGrid');
    const fbEl = el('utFeedbackMsg');

    if (sqNumEl) sqNumEl.textContent = `${player.name} • Petak ${sq}`;
    if (topicEl) topicEl.textContent = `${q.topik} • ${levelId[0].toUpperCase() + levelId.slice(1)}`;
    if (qTextEl) qTextEl.innerHTML = formatPecahan(q.soal);
    if (qVisEl) qVisEl.innerHTML = '';
    if (fbEl) {
      fbEl.innerHTML = '';
      fbEl.classList.add('hidden');
    }

    if (optsEl) {
      optsEl.innerHTML = '';
      q.opsi.forEach((optText, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ut-option-btn';
        btn.innerHTML = `
          <span class="ut-opt-letter">${OPTION_LETTERS[idx]}</span>
          <span>${formatPecahan(optText)}</span>`;
        btn.addEventListener('click', () => handleAnswer(player, q, idx, btn));
        optsEl.appendChild(btn);
      });
    }

    modal.style.display = 'flex';
    deps.sfx.pop();
    setStatus('❓', `<strong>${escapeText(player.name)}</strong> berhenti di petak soal ${sq}!`, 'question');
  }

  function handleAnswer(player, q, selectedIdx, clickedBtn) {
    const optsEl = el('utOptionsGrid');
    const fbEl = el('utFeedbackMsg');
    const allBtns = optsEl ? optsEl.querySelectorAll('.ut-option-btn') : [];
    allBtns.forEach((b) => { b.disabled = true; });

    const isCorrect = selectedIdx === q.jawaban;
    if (isCorrect) {
      clickedBtn.classList.add('correct');
      player.score += 10;
      player.correct++;
      deps.sfx.correct();
      deps.confetti.burst(35);
      addLog(`✅ ${player.name} benar (+10 skor, maju 3 petak)!`, 'log-correct');
      const user = deps.siswa ? deps.siswa() : null;
      if (user) {
        user.coins = (user.coins || 0) + 10;
        user.stars = (user.stars || 0) + 1;
        deps.updateProfiles();
      }
    } else {
      clickedBtn.classList.add('wrong');
      if (allBtns[q.jawaban]) allBtns[q.jawaban].classList.add('correct');
      player.wrong++;
      deps.sfx.wrong();
      addLog(`❌ ${player.name} salah di petak ${player.pos} (tetap di tempat).`, 'log-wrong');
    }

    syncPlayerProgress(player);
    updateHUD();

    if (!fbEl) return;
    fbEl.innerHTML = `
      <div class="exp-header ${isCorrect ? 'correct' : 'wrong'}">
        <i class="fa-solid ${isCorrect ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>
        <span>${isCorrect
          ? 'Benar! +10 Skor &amp; Maju 3 Petak!'
          : `Belum tepat. Jawaban benar: ${formatPecahan(q.opsi[q.jawaban])}`}</span>
      </div>
      <p class="exp-text">${formatPecahan(q.pembahasan)}</p>
      <button type="button" class="btn btn-primary" id="btnUtLanjut"></button>`;
    fbEl.classList.remove('hidden');
    fbEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const btnLanjut = el('btnUtLanjut');
    const countdown = (rem) => {
      if (!btnLanjut) return;
      btnLanjut.disabled = rem > 0;
      btnLanjut.innerHTML = rem > 0
        ? `Baca pembahasan dulu... ${rem}`
        : (isCorrect ? 'Maju 3 Petak <i class="fa-solid fa-arrow-right"></i>' : 'Lanjut <i class="fa-solid fa-arrow-right"></i>');
      if (rem > 0) later(() => countdown(rem - 1), 1000);
    };
    countdown(isCorrect ? 0 : 2);

    btnLanjut.addEventListener('click', () => {
      if (window.PecahanSuara) window.PecahanSuara.berhenti();
      deps.sfx.click();
      el('utQuestionModal').style.display = 'none';
      state.waitingAnswer = false;
      if (isCorrect) {
        const bonusTarget = Math.min(player.pos + 3, BOARD_SIZE);
        setStatus('🚀', `<strong>${escapeText(player.name)}</strong> maju 3 petak ke ${bonusTarget}!`);
        movePlayerStepByStep(player, bonusTarget, () => {
          landOn(player, player.pos, { allowQuestion: false, alreadySlid: false });
        });
      } else {
        nextTurn();
      }
    });
  }

  // ── Evaluasi Petak Tujuan ──
  async function finishPlayer(player) {
    if (player.finished) {
      nextTurn();
      return;
    }
    player.pos = BOARD_SIZE;
    player.finished = true;

    let order = 1;
    if (state.mode === 'hp_player' && window.PecahanTurnamen) {
      try {
        order = await window.PecahanTurnamen.klaimFinis(hp.code);
      } catch (e) {
        order = state.players.filter((p) => p.finished).length + 1;
      }
    } else {
      state.finishCount++;
      order = state.finishCount;
    }

    player.finishOrder = order;
    const bonus = FINISH_BONUS[order - 1] || 0;
    player.score += bonus;

    syncPlayerProgress(player);
    renderTokens();
    updateHUD();
    deps.sfx.celebrate();
    deps.confetti.burst(65);
    addLog(`🏁 ${player.name} finis peringkat #${order}!${bonus ? ` Bonus +${bonus} skor!` : ''}`, 'log-win');

    if (state.mode === 'hp_player') {
      state.rolling = false;
      const btnRoll = el('btnRollDice');
      if (btnRoll) btnRoll.disabled = true;
      setStatus('🏁', `<strong>Selamat! Kamu finis peringkat #${order}!</strong>${bonus ? ` (+${bonus} bonus)` : ''} Menunggu pemain lain...`, 'ladder');
      return;
    }

    const allDone = state.players.every((p) => p.finished);
    if (allDone) {
      later(() => endGame('all_finished'), 600);
    } else {
      setStatus('🏁', `<strong>${escapeText(player.name)}</strong> mencapai FINIS #${order}!${bonus ? ` (+${bonus} bonus)` : ''}`, 'ladder');
      later(nextTurn, 700);
    }
  }

  function landOn(player, sq, opts = {}) {
    const { allowQuestion = true, alreadySlid = false } = opts;
    syncPlayerProgress(player);
    updateHUD();

    if (sq >= BOARD_SIZE) {
      finishPlayer(player);
      return;
    }

    const isSnake = sq in SNAKES;
    const isLadder = sq in LADDERS;
    if (!alreadySlid && (isSnake || isLadder)) {
      const dest = isSnake ? SNAKES[sq] : LADDERS[sq];
      addLog(
        isSnake ? `🐍 ${player.name} kena ular (${sq} → ${dest}).` : `🪜 ${player.name} naik tangga (${sq} → ${dest}).`,
        isSnake ? 'log-snake' : 'log-ladder'
      );
      later(() => showEventModal(isSnake ? 'snake' : 'ladder', player, sq, dest, () => {
        jumpPlayerTo(player, dest, () => landOn(player, dest, { allowQuestion: false, alreadySlid: true }));
      }), 220);
      return;
    }

    if (allowQuestion && QUESTION_SQUARES.has(sq)) {
      later(() => showQuestionModal(player, sq), 240);
      return;
    }

    nextTurn();
  }

  function nextTurn() {
    if (state.gameOver) return;

    if (state.mode === 'hp_player') {
      const me = getActivePlayer();
      state.rolling = false;
      const btnRoll = el('btnRollDice');
      if (btnRoll) btnRoll.disabled = !me || me.finished;
      if (me && !me.finished) {
        setStatus('🎲', 'Tekan <strong>LEMPAR DADU</strong> lagi untuk terus melaju!');
      }
      updateHUD();
      renderTokens();
      return;
    }

    const total = state.players.length;
    let found = -1;
    for (let step = 1; step <= total; step++) {
      const candidate = (state.currentIdx + step) % total;
      if (!state.players[candidate].finished) {
        found = candidate;
        break;
      }
    }
    if (found === -1) {
      endGame('all_finished');
      return;
    }
    state.currentIdx = found;
    state.rolling = false;
    updateHUD();
    renderTokens();
    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = false;
    setStatus('🎲', `<strong>Giliran ${escapeText(state.players[found].name)}!</strong> Tekan <strong>LEMPAR DADU</strong>.`);
  }

  // ── Lempar Dadu ──
  function rollDice() {
    if (!state.active || state.rolling || state.waitingAnswer || state.waitingContinue || state.gameOver) return;
    if (state.mode === 'hp_host') return;
    const player = getActivePlayer();
    if (!player || player.finished) return;

    deps.sfx.pop();
    state.rolling = true;
    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = true;

    const dice = el('utDice');
    const diceEmoji = el('utDiceFace')?.querySelector('.dice-emoji');
    const diceVal = el('utDiceValue');
    if (dice) dice.classList.add('rolling');

    let ticks = 0;
    const activeSesi = sesi;
    const interval = setInterval(() => {
      if (activeSesi !== sesi || state.gameOver) {
        clearInterval(interval);
        if (dice) dice.classList.remove('rolling');
        return;
      }
      const temp = Math.floor(Math.random() * 6) + 1;
      if (diceEmoji) diceEmoji.textContent = DICE_FACES[temp - 1];
      ticks++;
      if (ticks >= 9) {
        clearInterval(interval);
        if (dice) dice.classList.remove('rolling');

        const rolled = Math.floor(Math.random() * 6) + 1;
        if (diceEmoji) diceEmoji.textContent = DICE_FACES[rolled - 1];
        if (diceVal) diceVal.textContent = rolled;

        const targetPos = Math.min(player.pos + rolled, BOARD_SIZE);
        addLog(`🎲 ${player.name}: dadu ${rolled} (menuju ${targetPos})`, 'log-move');
        setStatus('🚀', `<strong>${escapeText(player.name)}</strong> mendapat dadu <strong>${rolled}</strong> → petak ${targetPos}`);

        movePlayerStepByStep(player, targetPos, () => landOn(player, player.pos, { allowQuestion: true, alreadySlid: false }));
      }
    }, 60);
  }

  // ── Akhir Permainan: Podium 3 Besar & Tabel Skor ──
  function endGame(reason) {
    if (state.gameOver) return;
    state.gameOver = true;
    state.rolling = false;
    state.waitingAnswer = false;
    state.waitingContinue = false;
    stopGameTimers();
    closeAllModals();

    const btnRoll = el('btnRollDice');
    if (btnRoll) btnRoll.disabled = true;

    const ranked = rankPlayers();
    const winner = ranked[0];
    deps.sfx.celebrate();
    deps.confetti.burst(100);

    const refPlayer = state.mode === 'hp_player' ? (getActivePlayer() || winner) : winner;
    const topAsked = refPlayer ? (refPlayer.correct + refPlayer.wrong) : 0;
    const hasil = deps.Level
      ? deps.Level.selesai('ut', refPlayer ? refPlayer.correct : 0, Math.max(1, topAsked))
      : { bintang: 2, pesan: '', berikut: null };
    const user = deps.siswa ? deps.siswa() : null;
    if (user && refPlayer) {
      user.bestGameScore = Math.max(user.bestGameScore || 0, refPlayer.score);
      user.hasWonGame = true;
      user.stars = (user.stars || 0) + hasil.bintang;
      user.coins = (user.coins || 0) + 30;
      deps.updateProfiles();
    }

    const winSub = el('utWinSubtitle');
    if (winSub) {
      if (!winner) winSub.textContent = 'Permainan selesai.';
      else if (reason === 'timeout') winSub.textContent = `Waktu habis! Pemenangnya adalah ${winner.name} dengan ${winner.score} poin!`;
      else if (reason === 'tournament_finished') winSub.textContent = `Turnamen selesai! Pemenangnya adalah ${winner.name} dengan ${winner.score} poin!`;
      else winSub.textContent = `Semua pemain telah finis! Selamat kepada ${winner.name}!`;
    }

    const podium = el('utPodium');
    if (podium) {
      const medals = ['🥇', '🥈', '🥉'];
      podium.innerHTML = ranked.slice(0, 3).map((p, idx) => `
        <div class="ut-podium-slot rank-${idx + 1}">
          <div class="ut-podium-medal">${medals[idx]}</div>
          <span class="ut-pr-badge" style="background:${p.color}">${p.id}</span>
          <div class="ut-podium-name">${escapeText(p.name)}</div>
          <div class="ut-podium-score">${p.score} poin</div>
        </div>
      `).join('');
    }

    const tbody = el('utResultTableBody');
    if (tbody) {
      tbody.innerHTML = ranked.map((p, idx) => `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td>
            <div class="ut-result-player-cell">
              <span class="ut-pr-badge" style="background:${p.color}">${p.id}</span>
              <span>${escapeText(p.name)}</span>
            </div>
          </td>
          <td><strong>${p.score}</strong></td>
          <td>${p.correct} benar / ${p.wrong} salah</td>
          <td>${p.pos >= BOARD_SIZE ? '100 (Finis)' : (p.pos === 0 ? 'START' : `Petak ${p.pos}`)}</td>
        </tr>
      `).join('');
    }

    const btnAgain = el('btnUtPlayAgain');
    if (btnAgain) btnAgain.classList.toggle('hidden', state.mode !== 'pid');

    const winScreen = el('utWinScreen');
    if (winScreen) {
      winScreen.querySelectorAll('.win-star').forEach((s, i) => s.classList.toggle('kosong', i >= hasil.bintang));
      const msgEl = winScreen.querySelector('.level-hasil');
      if (msgEl) msgEl.textContent = hasil.pesan || '';
      const nextBtn = winScreen.querySelector('.btn-level-berikut');
      if (nextBtn) {
        nextBtn.classList.toggle('hidden', !hasil.berikut || state.mode !== 'pid');
        if (hasil.berikut && state.mode === 'pid') {
          nextBtn.textContent = `Main Level ${hasil.berikut.nama}`;
          nextBtn.onclick = () => {
            deps.sfx.click();
            winScreen.style.display = 'none';
            hasil.berikut.main();
          };
        }
      }
      winScreen.style.display = 'flex';
    }
  }

  // ── Handler Tombol Turnamen HP ──
  async function handleCreateRoom() {
    const btn = el('btnUtCreateRoom');
    setHpAlert('');
    if (btn) btn.disabled = true;
    try {
      const Turnamen = await waitTurnamenReady();
      const res = await Turnamen.buatRuangan({
        level: deps.Level ? deps.Level.kini('ut') : 'mudah',
        durationMin: config.hpDurationMin
      });
      deps.sfx.celebrate();
      enterRoomSession({
        role: 'host',
        code: res.code,
        uid: res.uid,
        room: { meta: res.meta, players: {} }
      });
    } catch (err) {
      deps.sfx.wrong();
      setHpAlert(err.pesan || err.message || 'Gagal membuat ruangan.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleJoinRoom() {
    const btn = el('btnUtJoinRoom');
    const code = el('utJoinCodeInput')?.value || '';
    const name = el('utJoinNameInput')?.value || '';
    setHpAlert('');
    if (btn) btn.disabled = true;
    try {
      const Turnamen = await waitTurnamenReady();
      const res = await Turnamen.gabungRuangan({ code, name });
      deps.sfx.celebrate();
      enterRoomSession({
        role: 'player',
        code: res.code,
        uid: res.uid,
        room: { meta: res.meta, players: { [res.uid]: res.player } }
      });
    } catch (err) {
      deps.sfx.wrong();
      setHpAlert(err.pesan || err.message || 'Gagal masuk ruangan.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function tryResumeTournament(autoOpenScreen) {
    try {
      const Turnamen = await waitTurnamenReady();
      const active = await Turnamen.cekSesiAktif();
      if (!active) return false;
      if (autoOpenScreen && deps.bukaUt) {
        deps.bukaUt(active.player ? active.player.name : '');
      }
      enterRoomSession(active);
      return true;
    } catch (e) {
      return false;
    }
  }

  // ── Resize listener ──
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.active) renderTokens();
    }, 100);
  });

  function bindEvents() {
    el('btnStartPidGame')?.addEventListener('click', () => {
      deps.sfx.celebrate();
      startPIDGame();
    });
    el('btnRollDice')?.addEventListener('click', rollDice);
    el('btnUtReset')?.addEventListener('click', () => {
      deps.sfx.click();
      if (state.mode !== 'pid' && window.PecahanTurnamen) {
        window.PecahanTurnamen.hapusSesiLokal();
      }
      showSetupView();
    });
    el('btnUtChangeSetup')?.addEventListener('click', () => {
      deps.sfx.click();
      showSetupView();
    });
    el('btnUtFinishNow')?.addEventListener('click', () => {
      if (!state.active || state.gameOver) return;
      if (state.mode === 'hp_host') {
        if (confirm('Akhiri turnamen untuk seluruh siswa sekarang?')) {
          deps.sfx.click();
          hp.endingSent = true;
          window.PecahanTurnamen?.akhiriRuangan(hp.code).catch(() => { hp.endingSent = false; });
        }
        return;
      }
      if (state.mode === 'hp_player') {
        if (confirm('Keluar dari tampilan turnamen? Kamu masih bisa bergabung lagi dengan kode yang sama.')) {
          deps.sfx.click();
          showSetupView();
        }
        return;
      }
      if (confirm('Akhiri permainan sekarang dan tampilkan hasil peringkat?')) {
        deps.sfx.click();
        endGame('manual');
      }
    });
    el('btnUtPlayAgain')?.addEventListener('click', () => {
      deps.sfx.click();
      startPIDGame();
    });

    // Tab Turnamen HP (Siswa vs Guru)
    document.querySelectorAll('.ut-role-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        deps.sfx.click();
        const which = tab.dataset.hpTab;
        document.querySelectorAll('.ut-role-tab').forEach((b) => {
          const active = b.dataset.hpTab === which;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        el('utHpPanelSiswa')?.classList.toggle('hidden', which !== 'siswa');
        el('utHpPanelGuru')?.classList.toggle('hidden', which !== 'guru');
        setHpAlert('');
      });
    });

    el('btnUtCreateRoom')?.addEventListener('click', handleCreateRoom);
    el('btnUtJoinRoom')?.addEventListener('click', handleJoinRoom);
    el('btnUtResumeRoom')?.addEventListener('click', () => {
      deps.sfx.click();
      tryResumeTournament(false);
    });
    el('btnUtLeaveLobby')?.addEventListener('click', () => {
      deps.sfx.click();
      if (window.PecahanTurnamen) window.PecahanTurnamen.hapusSesiLokal();
      showSetupView();
    });
    el('btnUtHostStart')?.addEventListener('click', async () => {
      const btn = el('btnUtHostStart');
      if (btn) btn.disabled = true;
      try {
        if (!hp.code) throw new Error('Kode ruangan tidak ditemukan.');
        deps.sfx.celebrate();
        const roomAfter = await window.PecahanTurnamen.mulaiRuangan(hp.code);
        if (!hp.arenaBuilt && roomAfter && roomAfter.meta && roomAfter.meta.status === 'playing') {
          renderTournamentFromRoom(roomAfter);
        }
      } catch (e) {
        console.error('[Turnamen] Gagal memulai turnamen:', e);
        if (btn) btn.disabled = false;
        const detail = (e && (e.pesan || e.message || e.code)) || 'Kesalahan tidak diketahui';
        alert(`Gagal memulai turnamen: ${detail}`);
      }
    });

    // Jika kembali ke lobby game/menu utama, hentikan pendengar & timer agar bersih
    document.querySelectorAll('#gameViewUlarTangga .btnBackToGameLobby, #gameViewUlarTangga .btnBackToMain').forEach((b) => {
      b.addEventListener('click', () => {
        stopGameTimers();
        cleanupTournamentListeners();
        sesi++;
        state.active = false;
      });
    });
  }

  function mulai(alat) {
    deps = alat;
    bindEvents();
    loadQuestionBank();
    // Jika halaman dimuat ulang saat masih punya sesi turnamen aktif, pulihkan otomatis
    if (window.localStorage && localStorage.getItem('pecahan_ut_turnamen_v1')) {
      tryResumeTournament(true);
    }
  }

  function initSession() {
    showSetupView();
  }

  window.PecahanUlarTangga = {
    mulai,
    initSession,
    _konfig: () => ({ COLS, ROWS, BOARD_SIZE, LADDERS, SNAKES, QUESTION_SQUARES }),
    _grid: squareToGrid,
    _formatPecahan: formatPecahan,
    _state: () => state
  };
})();
