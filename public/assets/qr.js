/* Draws a QR code for a short web address (up to 42 letters). Only the Pay page loads this. */
globalThis.CMQR = (address) => {
  const SIZE = 29, DATA = 44, FIX = 26; // the 29 by 29 kind, readable with about 15% of it covered
  const bytes = new TextEncoder().encode(address);
  if (bytes.length > 42) return null;

  // The address as numbers, padded to a fixed length.
  const bin = (n) => n.toString(2).padStart(8, "0");
  let bits = `0100${bin(bytes.length)}${[...bytes].map(bin).join("")}0000`;
  const words = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; words.length < DATA; i++) words.push(i % 2 ? 0x11 : 0xec);

  // Extra numbers that let a camera fix the parts it can't see.
  const exp = [1], log = [];
  for (let i = 1; i < 255; i++) { const x = exp[i - 1] * 2; exp[i] = x > 255 ? x ^ 0x11d : x; }
  exp.forEach((x, i) => { log[x] = i; });
  const times = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
  let gen = [1];
  for (let i = 0; i < FIX; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= times(g, exp[i]); });
    gen = next;
  }
  const fix = new Array(FIX).fill(0);
  words.forEach((w) => {
    const lead = w ^ fix.shift();
    fix.push(0);
    gen.slice(1).forEach((g, j) => { fix[j] ^= times(g, lead); });
  });
  bits = [...words, ...fix].map(bin).join("");

  // The fixed parts: three corner squares, the small square, the dotted lines and the format marks.
  const grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
  const square = (row, col, size, dark) => {
    for (let y = -1; y <= size; y++) for (let x = -1; x <= size; x++) {
      const r = row + y, c = col + x;
      if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) continue;
      const inside = y >= 0 && x >= 0 && y < size && x < size;
      if (inside || size === 7) grid[r][c] = inside && dark(Math.max(Math.abs(y - (size - 1) / 2), Math.abs(x - (size - 1) / 2)));
    }
  };
  for (const [r, c] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) square(r, c, 7, (d) => d !== 2);
  square(20, 20, 5, (d) => d !== 1);
  for (let i = 8; i < SIZE - 8; i++) grid[6][i] = grid[i][6] = i % 2 === 0;
  grid[SIZE - 8][8] = true;
  [..."101010000010010"].forEach((b, i) => {
    const on = b === "1";
    if (i < 8) grid[8][i < 6 ? i : i + 1] = on; else grid[i === 8 ? 7 : 14 - i][8] = on;
    if (i < 7) grid[SIZE - 1 - i][8] = on; else grid[8][SIZE - 15 + i] = on;
  });

  // The rest fills in from the bottom right, two columns at a time, going up and down.
  let at = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let k = 0; k < SIZE; k++) for (const c of [right, right - 1]) {
      const r = up ? SIZE - 1 - k : k;
      if (grid[r][c] === null) grid[r][c] = (bits[at++] === "1") !== ((r + c) % 2 === 0);
    }
  }
  const path = grid.flatMap((row, r) => row.map((on, c) => (on ? `M${c + 4} ${r + 4}h1v1h-1z` : ""))).join("");
  return { size: SIZE + 8, path };
};
