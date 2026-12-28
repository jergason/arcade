export type Paint = CanvasRenderingContext2D;

export function layer(w: number, h: number, draw: (ctx: Paint) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  return canvas;
}

export function rect(c: Paint, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// Rasterize at the art's native resolution, including diagonals and fine outlines.
export function polygon(c: Paint, color: string, ...points: number[]) {
  const ys = points.filter((_, i) => i % 2);
  for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i += 2) {
      const j = (i + 2) % points.length;
      const a = points[i + 1],
        b = points[j + 1];
      if (y >= Math.min(a, b) && y < Math.max(a, b)) {
        xs.push(Math.round(points[i] + ((y - a) / (b - a)) * (points[j] - points[i])));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i < xs.length; i += 2) rect(c, color, xs[i], y, xs[i + 1] - xs[i]);
  }
}

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Five by seven bitmap alphabet. Each number is one column, low bit at the top.
const charset: Record<string, number[]> = {
  o: [56, 68, 68, 68, 56],
  f: [8, 126, 9, 1, 2],
  A: [126, 9, 9, 9, 126],
  B: [127, 73, 73, 73, 54],
  C: [62, 65, 65, 65, 34],
  D: [127, 65, 65, 65, 62],
  E: [127, 73, 73, 73, 65],
  F: [127, 9, 9, 9, 1],
  G: [62, 65, 73, 73, 122],
  H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65],
  J: [32, 64, 65, 63, 1],
  K: [127, 8, 20, 34, 65],
  L: [127, 64, 64, 64, 64],
  M: [127, 2, 12, 2, 127],
  N: [127, 4, 8, 16, 127],
  O: [62, 65, 65, 65, 62],
  P: [127, 9, 9, 9, 6],
  Q: [62, 65, 81, 33, 94],
  R: [127, 9, 25, 41, 70],
  S: [38, 73, 73, 73, 50],
  T: [1, 1, 127, 1, 1],
  U: [63, 64, 64, 64, 63],
  V: [31, 32, 64, 32, 31],
  W: [127, 32, 24, 32, 127],
  X: [99, 20, 8, 20, 99],
  Y: [7, 8, 112, 8, 7],
  Z: [97, 81, 73, 69, 67],
  0: [62, 81, 73, 69, 62],
  1: [0, 66, 127, 64, 0],
  2: [98, 81, 73, 73, 70],
  3: [34, 65, 73, 73, 54],
  4: [24, 20, 18, 127, 16],
  5: [39, 69, 69, 69, 57],
  6: [62, 73, 73, 73, 50],
  7: [1, 113, 9, 5, 3],
  8: [54, 73, 73, 73, 54],
  9: [38, 73, 73, 73, 62],
  '+': [8, 8, 62, 8, 8],
  '-': [8, 8, 8, 8, 8],
  '/': [96, 16, 8, 4, 3],
  '.': [0, 96, 96, 0, 0],
  '!': [0, 0, 95, 0, 0],
  '>': [0, 65, 34, 20, 8],
  ':': [0, 0, 54, 0, 0],
};

export function print(
  c: Paint,
  label: string,
  x: number,
  y: number,
  color: string,
  size = 2,
  align: 'left' | 'right' | 'center' = 'left',
  bold = false,
) {
  const advance = 6 * size + (bold ? size - 1 : 0);
  const w = label.length * advance - size;
  const offset = align === 'left' ? 0 : align === 'right' ? w : w / 2;
  c.fillStyle = color;
  [...label].forEach((ch, i) =>
    charset[ch]?.forEach((bits, col) => {
      for (let j = 0; j < 7; j++) {
        if (bits & (1 << j))
          c.fillRect(
            Math.round(x - offset + i * advance + col * size),
            Math.round(y + j * size),
            bold ? 2 * size - 1 : size,
            size,
          );
      }
    }),
  );
}
