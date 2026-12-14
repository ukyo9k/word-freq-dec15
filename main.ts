// Fastest Top-10 Word Frequency Sprint in Node
//
// Two counting paths, chosen by sampling the average word length in
// the first 16 KiB:
//
// 1. Ordinary text (the common case): one pass over the raw input
//    bytes with a hand-rolled open-addressing hash table. Words are
//    never materialised as strings while counting: each table slot
//    remembers the offset and length of a word's first occurrence in
//    the input buffer, plus its hash and count. A repeat occurrence
//    is confirmed by comparing its bytes against that first
//    occurrence (natively via Buffer.compare for long words), so
//    hash collisions can never merge distinct words, and words like
//    "constructor" need no special casing. Only the final ten words
//    are decoded to strings for output.
//
// 2. Very long words (average over 24 letters): a per-byte JavaScript
//    scan stops paying off, so the text is split natively and counted
//    in a Map instead.
//
// Either way the top ten are selected in one pass, keeping a small
// insertion-sorted list ordered by count descending, then word
// ascending in byte order (a word that is a prefix of another first).
// A candidate tied with the current 10th place is compared against it
// lexicographically, so ties at the boundary are resolved exactly.

const { readdirSync, readFileSync, writeFileSync } = require('fs');

const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Sample the average word length to pick the counting path.
const sampleEnd = n < 16384 ? n : 16384;
let sampleWords = 0;
let inWord = false;
for (let i = 0; i < sampleEnd; i++) {
  const c = buf[i];
  if (c >= 97 && c <= 122) {
    if (!inWord) { sampleWords++; inWord = true; }
  } else {
    inWord = false;
  }
}
const longWords = sampleWords > 0 && sampleEnd / sampleWords > 24;

let out = '';

if (longWords) {
  const parts = buf.toString('latin1').split(/[^a-z]+/);
  const counts = new Map();
  for (let k = 0; k < parts.length; k++) {
    const w = parts[k];
    if (w) counts.set(w, (counts.get(w) || 0) + 1);
  }
  const best = []; // [word, count], insertion-sorted, at most 10
  for (const [w, c] of counts) {
    if (best.length === 10) {
      const last = best[9];
      if (c < last[1] || (c === last[1] && w > last[0])) continue;
    }
    let pos = best.length < 10 ? best.length : 9;
    while (pos > 0) {
      const p = best[pos - 1];
      if (c > p[1] || (c === p[1] && w < p[0])) pos--;
      else break;
    }
    if (best.length < 10) best.length++;
    for (let k = best.length - 1; k > pos; k--) best[k] = best[k - 1];
    best[pos] = [w, c];
  }
  for (let k = 0; k < best.length; k++) out += best[k][0] + ' ' + best[k][1] + '\n';
} else {
  // Table capacity: a power of two sized to the input, grown
  // (rehashing only the occupied slots) if the distinct-word load
  // passes 70%.
  let cap = 1024;
  while (cap < n / 16 && cap < 524288) cap <<= 1;
  let mask = cap - 1;
  let hashes = new Int32Array(cap);
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap); // 0 marks an empty slot
  let occupied = new Int32Array(cap);
  let occupiedCount = 0;
  let distinct = 0;

  const grow = () => {
    const oldHashes = hashes;
    const oldStarts = starts;
    const oldLens = lens;
    const oldCounts = counts;
    const oldCap = cap;
    cap <<= 1;
    mask = cap - 1;
    hashes = new Int32Array(cap);
    starts = new Int32Array(cap);
    lens = new Int32Array(cap);
    counts = new Int32Array(cap);
    occupied = new Int32Array(cap);
    occupiedCount = 0;
    for (let s = 0; s < oldCap; s++) {
      if (oldCounts[s] === 0) continue;
      const h = oldHashes[s];
      let slot = (h ^ (h >>> 16)) & mask;
      while (counts[slot] !== 0) slot = (slot + 1) & mask;
      hashes[slot] = h;
      starts[slot] = oldStarts[s];
      lens[slot] = oldLens[s];
      counts[slot] = oldCounts[s];
      occupied[occupiedCount++] = slot;
    }
  };

  let i = 0;
  while (i < n) {
    let c = buf[i];
    if (c < 97 || c > 122) { i++; continue; } // whitespace between words
    const start = i;
    let h = 0;
    while (i < n) {
      c = buf[i];
      if (c < 97 || c > 122) break;
      h = ((h << 5) - h + c) | 0; // polynomial rolling hash, base 31
      i++;
    }
    const len = i - start;
    let slot = (h ^ (h >>> 16)) & mask;
    for (;;) {
      if (counts[slot] === 0) {
        if (distinct + 1 > cap * 0.7) {
          grow();
          slot = (h ^ (h >>> 16)) & mask;
          continue;
        }
        starts[slot] = start;
        lens[slot] = len;
        hashes[slot] = h;
        counts[slot] = 1;
        distinct++;
        occupied[occupiedCount++] = slot;
        break;
      }
      if (hashes[slot] === h && lens[slot] === len) {
        const first = starts[slot];
        let equal;
        if (len > 64) {
          equal = buf.compare(buf, start, start + len, first, first + len) === 0;
        } else {
          equal = true;
          for (let k = 0; k < len; k++) {
            if (buf[first + k] !== buf[start + k]) { equal = false; break; }
          }
        }
        if (equal) { counts[slot]++; break; }
      }
      slot = (slot + 1) & mask;
    }
  }

  // Byte-order comparison of two words in the buffer: negative when
  // the first word sorts before the second, prefix words first.
  const compareWords = (aStart, aLen, bStart, bLen) => {
    const m = aLen < bLen ? aLen : bLen;
    if (m > 64) {
      const r = buf.compare(buf, bStart, bStart + m, aStart, aStart + m);
      if (r !== 0) return r;
    } else {
      for (let k = 0; k < m; k++) {
        const d = buf[aStart + k] - buf[bStart + k];
        if (d !== 0) return d;
      }
    }
    return aLen - bLen;
  };

  const bestStarts = new Int32Array(10);
  const bestLens = new Int32Array(10);
  const bestCounts = new Int32Array(10);
  let bestCount = 0;

  for (let idx = 0; idx < occupiedCount; idx++) {
    const slot = occupied[idx];
    const start = starts[slot];
    const len = lens[slot];
    const count = counts[slot];
    if (bestCount === 10) {
      if (count < bestCounts[9]) continue;
      if (count === bestCounts[9] &&
          compareWords(start, len, bestStarts[9], bestLens[9]) > 0) continue;
    }
    let pos = bestCount < 10 ? bestCount : 9;
    while (pos > 0) {
      if (count > bestCounts[pos - 1] ||
          (count === bestCounts[pos - 1] &&
           compareWords(start, len, bestStarts[pos - 1], bestLens[pos - 1]) < 0)) {
        pos--;
      } else break;
    }
    if (bestCount < 10) bestCount++;
    for (let k = bestCount - 1; k > pos; k--) {
      bestStarts[k] = bestStarts[k - 1];
      bestLens[k] = bestLens[k - 1];
      bestCounts[k] = bestCounts[k - 1];
    }
    bestStarts[pos] = start;
    bestLens[pos] = len;
    bestCounts[pos] = count;
  }

  for (let k = 0; k < bestCount; k++) {
    out += buf.toString('latin1', bestStarts[k], bestStarts[k] + bestLens[k]) +
           ' ' + bestCounts[k] + '\n';
  }
}

const id = name.endsWith('.in') ? name.slice(0, -3) : name;
writeFileSync('/output/' + id + '.out', out);
