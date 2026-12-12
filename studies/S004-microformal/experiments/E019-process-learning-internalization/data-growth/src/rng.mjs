// src/rng.mjs -- deterministic PRNG and hashing for the E019 data-growth pipeline.
// SplitMix64-seeded xoshiro128** with 32-bit integer arithmetic only.
// Stable across Node versions/platforms. Owned by Lead.

export function hash32(...labels) {
  // FNV-1a 32-bit over the label text (joined with U+001F).
  let h = 0x811c9dc5;
  const text = labels.map(String).join("\u001f");
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mix32(state) {
  // splitmix32 one step, returns [value, newState]
  state = (state + 0x9e3779b9) >>> 0;
  let z = state;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  return [z, state];
}

function initXoshiro(seedU32) {
  let state = seedU32 >>> 0;
  const out = [];
  for (let i = 0; i < 4; i++) {
    const [v, s] = mix32(state);
    out.push(v);
    state = s;
  }
  // xoshiro requires non-zero state; guard deterministically.
  if ((out[0] ^ out[1] ^ out[2] ^ out[3]) === 0) out[0] = 0x9e3779b9;
  return out;
}

const rotl = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;

export function makeRng(seedU32) {
  const s = initXoshiro(seedU32);
  let i = 0;

  function nextU32() {
    const result = Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;
    const t = (s[1] << 9) >>> 0;
    s[2] = (s[2] ^ s[0]) >>> 0;
    s[3] = (s[3] ^ s[1]) >>> 0;
    s[1] = (s[1] ^ s[2]) >>> 0;
    s[0] = (s[0] ^ s[3]) >>> 0;
    s[2] = (s[2] ^ t) >>> 0;
    s[3] = rotl(s[3], 11);
    return result;
  }

  // Warm up one round to avoid low-entropy first values on very small seeds.
  nextU32();

  return {
    seed: seedU32 >>> 0,
    nextU32,
    float() {
      return nextU32() / 4294967296;
    },
    int(maxExclusive) {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new Error("makeRng().int requires positive integer");
      }
      // rejection sampling for exact uniformity
      const limit = 4294967296 - (4294967296 % maxExclusive);
      let x;
      do {
        x = nextU32();
      } while (x >= limit);
      return x % maxExclusive;
    },
    range(minInclusive, maxInclusive) {
      return minInclusive + this.int(maxInclusive - minInclusive + 1);
    },
    pick(array) {
      if (!Array.isArray(array) || array.length === 0) throw new Error("pick requires non-empty array");
      return array[this.int(array.length)];
    },
    shuffle(array) {
      for (let j = array.length - 1; j > 0; j--) {
        const k = this.int(j + 1);
        const tmp = array[j];
        array[j] = array[k];
        array[k] = tmp;
      }
      return array;
    },
    bool(p) {
      return this.float() < p;
    },
    weightedIndex(weights) {
      const total = weights.reduce((a, b) => a + b, 0);
      let r = this.float() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r < 0) return i;
      }
      return weights.length - 1;
    },
  };
}

export function deriveSeed(baseSeed, ...labels) {
  const h = hash32(baseSeed, ...labels);
  // mix the hash once more for stream separation
  return mix32(h)[0] >>> 0;
}

export function deriveRng(baseSeed, ...labels) {
  return makeRng(deriveSeed(baseSeed, ...labels));
}

export function splitCounts(total, weights) {
  // Deterministic largest-remainder allocation of total across weights.
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new Error("splitCounts requires positive weight sum");
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let assigned = floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  let cursor = 0;
  while (assigned < total) {
    const { idx } = order[cursor % order.length];
    floors[idx] += 1;
    assigned += 1;
    cursor += 1;
  }
  return floors;
}
