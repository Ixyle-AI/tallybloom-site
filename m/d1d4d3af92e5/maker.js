// TallyBloom personalised puzzle maker - runs entirely in the buyer's browser (no server).
// Port of build/wordsearch.py (placement, filler from the puzzle's own letters, repair loop,
// rudeness guard, "every word exactly once" check) plus a substitution "secret message" puzzle.
(function (root) {
  "use strict";
  const DIRS = { E: [0, 1], S: [1, 0], SE: [1, 1], NE: [-1, 1], W: [0, -1], N: [-1, 0], NW: [-1, -1], SW: [1, -1] };
  const WEIGHTS = { E: 5, S: 5, SE: 3, NE: 3, W: 1, N: 1, NW: 1, SW: 1 };
  const BLOCKLIST = ["ASS", "ARSE", "BUTT", "BOOB", "CRAP", "CUM", "CUNT", "DAMN", "DICK", "DILDO", "DUMB", "FAG",
    "FART", "FUCK", "HELL", "JIZZ", "KILL", "NAZI", "NIGGA", "NIGGER", "PEE", "PENIS", "PISS", "POO", "POOP", "PORN",
    "PUBE", "RAPE", "SEX", "SHIT", "SLUT", "SUCK", "TIT", "TITS", "TURD", "TWAT", "VAGINA", "WANK", "WHORE", "HATE",
    "UGLY", "STUPID", "IDIOT", "RACIST"];

  function rng(seed) {            // mulberry32: same seed -> same puzzle
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

  function cleanWords(list) {
    const out = [];
    for (const raw of list) {
      const w = String(raw).toUpperCase().replace(/[^A-Z]/g, "");
      if (w.length >= 2 && !out.includes(w)) out.push(w);
    }
    return out;
  }

  const LINES = {};
  function lines(n) {               // every straight line (8 directions) as a list of cells, cached per size
    if (LINES[n]) return LINES[n];
    const out = [];
    for (const [dr, dc] of Object.values(DIRS)) {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const pr = r - dr, pc = c - dc;
        if (pr >= 0 && pr < n && pc >= 0 && pc < n) continue;     // not a line start
        const cells = []; let rr = r, cc = c;
        while (rr >= 0 && rr < n && cc >= 0 && cc < n) { cells.push([rr, cc]); rr += dr; cc += dc; }
        out.push(cells);
      }
    }
    LINES[n] = out;
    return out;
  }

  function findAll(g, word) {
    // a palindrome (MOM, ANNA) reads the same both ways along the same cells: count those cells once
    const n = g.length, found = [], seen = new Set();
    for (const cells of lines(n)) {
      const s = cells.map(([r, c]) => g[r][c]).join("");
      let i = s.indexOf(word);
      while (i !== -1) {
        const hit = cells.slice(i, i + word.length);
        const key = hit.map(([r, c]) => r * 100 + c).sort((a, b) => a - b).join(",");
        if (!seen.has(key)) { seen.add(key); found.push(hit); }
        i = s.indexOf(word, i + 1);
      }
    }
    return found;
  }

  function activeBlocklist(words) {
    return BLOCKLIST.filter(b => !words.includes(b) &&
      !words.some(w => w.includes(b) || w.split("").reverse().join("").includes(b)));
  }

  function problems(g, words, placements) {
    const out = [];
    for (const w of words) { const k = findAll(g, w).length; if (k !== 1) out.push(w + " appears " + k + " times"); }
    for (const p of placements) if (p.cells.map(([r, c]) => g[r][c]).join("") !== p.word) out.push("answer key wrong for " + p.word);
    for (const b of activeBlocklist(words)) if (findAll(g, b).length) out.push("filler spells " + b);
    return out;
  }

  function sizeFor(words) {
    const longest = Math.max(...words.map(w => w.length));
    const letters = words.reduce((a, w) => a + w.length, 0);
    let n = Math.max(10, longest);
    while (n * n < letters * 2.2 && n < 18) n++;
    return n;
  }

  function wordSearch(rawWords, seed) {
    const words = cleanWords(rawWords).sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
    if (words.length < 3) throw new Error("Please enter at least 3 words.");
    if (words.some(w => w.length > 18)) throw new Error("Words can be at most 18 letters.");
    for (const a of words) for (const b of words) {
      if (a !== b && (b.includes(a) || b.split("").reverse().join("").includes(a)))
        throw new Error(a + " is hidden inside " + b + ", so it would be found twice. Please remove one of them.");
    }
    const deadline = Date.now() + 6000;
    const r = rng(seed);
    const dirs = []; for (const d in WEIGHTS) for (let i = 0; i < WEIGHTS[d]; i++) dirs.push(d);
    for (let size = sizeFor(words); size <= 18; size++) {
      for (let attempt = 0; attempt < 150 && Date.now() < deadline; attempt++) {
        const grid = Array.from({ length: size }, () => Array(size).fill(""));
        const placements = []; let ok = true;
        for (const w of words) {
          let placed = false;
          for (let t = 0; t < 300 && !placed; t++) {
            const d = pick(r, dirs), [dr, dc] = DIRS[d];
            const r0 = Math.floor(r() * size), c0 = Math.floor(r() * size);
            const r1 = r0 + dr * (w.length - 1), c1 = c0 + dc * (w.length - 1);
            if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue;
            const cells = []; for (let i = 0; i < w.length; i++) cells.push([r0 + dr * i, c0 + dc * i]);
            if (cells.every(([rr, cc], i) => grid[rr][cc] === "" || grid[rr][cc] === w[i])) {
              cells.forEach(([rr, cc], i) => { grid[rr][cc] = w[i]; });
              placements.push({ word: w, cells, dir: d }); placed = true;
            }
          }
          if (!placed) { ok = false; break; }
        }
        if (!ok) continue;
        const pool = words.join("");
        const fixed = new Set(); placements.forEach(p => p.cells.forEach(([rr, cc]) => fixed.add(rr + "," + cc)));
        const g = grid.map(row => row.map(ch => ch || pick(r, pool)));
        for (let k = 0; k < 400; k++) {
          const bad = [];
          const grab = cells => { const free = cells.filter(([rr, cc]) => !fixed.has(rr + "," + cc)); if (free.length) bad.push(pick(r, free)); };
          for (const w of words) { const occ = findAll(g, w); if (occ.length > 1) occ.forEach(grab); }
          for (const b of activeBlocklist(words)) findAll(g, b).forEach(grab);
          if (!bad.length) break;
          bad.forEach(([rr, cc]) => { g[rr][cc] = pick(r, pool); });
        }
        if (!problems(g, words, placements).length) return { type: "wordsearch", size, grid: g, words, placements };
      }
    }
    throw new Error("These words don't fit well together. Try fewer or shorter words.");
  }

  function secretMessage(text, seed, hints) {
    const msg = String(text).toUpperCase().replace(/\s+/g, " ").trim();
    const letters = [...new Set(msg.replace(/[^A-Z]/g, "").split(""))];
    if (letters.length < 5) throw new Error("Please write a longer message (at least a few words).");
    if (msg.length > 220) throw new Error("Please keep the message under 220 characters.");
    const r = rng(seed);
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    let perm;
    do {                         // derangement: no letter stands for itself
      perm = A.slice();
      for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    } while (perm.some((ch, i) => ch === A[i]));
    const enc = {}; A.forEach((ch, i) => { enc[ch] = perm[i]; });
    const coded = msg.split("").map(ch => enc[ch] || ch).join("");
    const counts = {}; msg.replace(/[^A-Z]/g, "").split("").forEach(ch => { counts[ch] = (counts[ch] || 0) + 1; });
    const nh = hints == null ? Math.min(4, Math.max(2, Math.round(letters.length / 5))) : hints;
    const hintLetters = letters.sort((a, b) => counts[b] - counts[a] || (a < b ? -1 : 1)).slice(0, nh);
    const decoded = coded.split("").map(ch => { const k = A.find(x => enc[x] === ch); return k || ch; }).join("");
    return { type: "secret", message: msg, coded, hints: hintLetters.map(p => [enc[p], p]), roundTrip: decoded === msg };
  }

  const api = { wordSearch, secretMessage, findAll, problems, cleanWords, rng };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TBMaker = api;
})(typeof window !== "undefined" ? window : this);
