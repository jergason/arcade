export type Pen = CanvasRenderingContext2D;

export const rect = (ctx: Pen, color: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

export const glow = (ctx: Pen, x: number, y: number, radius: number, color: string) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

export const pixels = (ctx: Pen, rows: string[], palette: Record<string, string>, size = 2) => {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (color) rect(ctx, color, x * size, y * size, size, size);
    }
  });
};

const font: Record<string, string> = {
  A: '0e11111f111111', C: '0f10101010100f', E: '1f10101e10101f', I: '1f04040404041f',
  K: '11121418141211', M: '111b1515111111', N: '11191915131311', O: '0e11111111110e',
  R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e',
  X: '11110a040a1111', Y: '11110a04040404', '!': '04040404040004',
  '0': '0e11111315110e', '1': '040c040404040e', '2': '1e01010e10101f',
  '3': '1e01010e01011e', '4': '1212121f020202', '5': '1f10101e01011e', '6': '0e10101e11110e',
};

export const label = (ctx: Pen, text: string, x: number, y: number, color: string, scale = 2, bold = 0) => {
  const start = x - Math.floor((text.length * 6 - 1) * scale / 2);
  [...text].forEach((char, i) => {
    for (let r = 0; r < 7; r++) {
      const bits = parseInt(font[char].slice(2 * r, 2 * r + 2), 16);
      for (let c = 0; c < 5; c++) {
        if (bits & 16 >> c) rect(ctx, color, start + (i * 6 + c) * scale, y + r * scale, scale + bold, scale);
      }
    }
  });
};
