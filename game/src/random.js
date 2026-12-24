// Seeded randomness: mulberry32 for draws, and a smooth value-noise field for the island shapes.
// The same seed builds the same isles every time, which is what keeps the staged scenes fixed.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** A tileable-ish lattice noise: integer lattice values from the seed, bilinear between them. */
export function makeNoise2D(seed) {
  function lattice(ix, iy) {
    let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ (seed | 0);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  return function noise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const top = lattice(ix, iy) + (lattice(ix + 1, iy) - lattice(ix, iy)) * fx;
    const bottom = lattice(ix, iy + 1) + (lattice(ix + 1, iy + 1) - lattice(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Two octaves of the lattice: broad shapes with a little grain on top. */
export function fbm(noise, x, y) {
  return noise(x, y) * 0.72 + noise(x * 2.7 + 41.3, y * 2.7 + 17.9) * 0.28;
}
