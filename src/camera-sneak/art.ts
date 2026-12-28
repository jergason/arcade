export type Pen = CanvasRenderingContext2D;
type Paint = Pen['fillStyle'];

// Keep the illustrated edges sharp when the board fills a high-density screen.
export const boardScale = 2;

export const ink = '#211f23';
export const paper = '#ffefce';
export const red = '#ea442a';
export const gold = '#ffb730';

export const at = (ctx: Pen, x: number, y: number, rotation: number, draw: () => void) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  draw();
  ctx.restore();
};

export const rect = (ctx: Pen, color: Paint, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

export const circle = (ctx: Pen, color: Paint, x: number, y: number, rx: number, ry = rx) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fill();
};

export const shape = (ctx: Pen, fill: Paint | null, path: Path2D | string, stroke?: string, width = 1) => {
  const p = typeof path === 'string' ? new Path2D(path) : path;
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(p);
  }
};

export const caption = (ctx: Pen, text: string, color: string, size: number) => {
  ctx.font = `900 ${size}px "Avenir Next", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
};

export const catHead = (ctx: Pen, outline?: string) => {
  shape(ctx, ink, 'M-14 -13L-4 -6Q0 -7 5 -6L13 -14L14 2Q13 11 1 11Q-12 11 -14 2Z', outline, 3);
  for (const side of [-1, 1]) {
    at(ctx, side * 6, 1, side * -0.12, () => {
      circle(ctx, paper, 0, 0, 4.5, 4.7);
      circle(ctx, ink, 1.8, -0.2, 1.6, 3.2);
    });
    at(ctx, 0, 0, 0, () => {
      ctx.scale(side, 1);
      shape(ctx, ink, 'M11 3L21 1L21 2.5ZM10 5L20 6L19 7.4Z');
    });
  }
  shape(ctx, red, 'M-1.6 4L2 4L.2 6Z');
};

export const jewel = (ctx: Pen, x: number, y: number, scale: number) => {
  at(ctx, x, y, 0, () => {
    ctx.scale(scale, scale);
    shape(ctx, '#225cc2', 'M-14 -3L-8 -10L7 -11L14 -4L0 12Z', ink, 4);
    shape(ctx, '#7ccdff', 'M-14 -3L-8 -10L7 -11L14 -4Z');
    shape(ctx, '#fffbed', 'M-7 -3L0 -10L6 -4Z');
    shape(ctx, '#3893f6', 'M-7 -3L6 -4L0 12Z');
    shape(ctx, '#203e8c', 'M6 -4H14L0 12Z');
  });
};
