import { layer, polygon, randomSequence, rect, type Paint } from './pixels';

const palettes = [
  [
    '#090b29',
    '#201858',
    '#58349a',
    '#bb538e',
    '#ff9d70',
    '#804799',
    '#462973',
    '#251c53',
    '#110f32',
    '#fd6880',
  ],
  [
    '#160e28',
    '#381335',
    '#902339',
    '#ef472c',
    '#ffb836',
    '#b43129',
    '#701c31',
    '#39132d',
    '#1b0f24',
    '#ff9532',
  ],
  [
    '#071332',
    '#15366c',
    '#366abc',
    '#60bfdd',
    '#dbf9ee',
    '#5998cc',
    '#3366a1',
    '#19386d',
    '#101d46',
    '#64f8fa',
  ],
  [
    '#061918',
    '#0f352e',
    '#1c5c43',
    '#4c9d5c',
    '#b8eb72',
    '#1e4f3c',
    '#12382c',
    '#0c2620',
    '#071714',
    '#a4ff5e',
  ],
];

export function sparkle(c: Paint, x: number, y: number, color: string) {
  rect(c, color, x - 1, y, 3);
  rect(c, color, x, y - 2, 1, 5);
  rect(c, '#fffdee', x, y);
}

function planet(c: Paint, cx: number, cy: number, radius: number, level: number) {
  const colors = [
    ['#ffe7af', '#ffc48e', '#ff9a80', '#f67686', '#db5c94', '#ac4b98', '#783c96', '#57358c'],
    ['#fff5a1', '#ffe676', '#ffb04c', '#ff883f', '#ff622a', '#eb4229', '#bb2e2c', '#882338'],
    ['#edffff', '#b6fff3', '#93f8f3', '#6ee1f4', '#6bb5ec', '#628fe3', '#5478d5', '#4352bb'],
    ['#e5ffc2', '#aaf284', '#66d98c', '#3db397', '#2d848d', '#285a7a', '#223866', '#18224a'],
  ][level];
  const r = randomSequence(745);
  const halo = c.createRadialGradient(cx, cy, radius, cx, cy, radius * 1.8);
  halo.addColorStop(0, colors[3] + '40');
  halo.addColorStop(1, colors[3] + '00');
  c.fillStyle = halo;
  c.fillRect(0, 0, 400, 225);

  // A tilted orbital ring, with a gap between the two bands.
  const ring = (front: boolean) => {
    for (let x = -radius * 2; x <= radius * 2; x++) {
      const edge = Math.sqrt(1 - (x / (radius * 2)) ** 2);
      const y = cy - x * 0.36 + (front ? 1 : -1) * radius * 0.23 * edge;
      const w = Math.round(1 + 3 * edge);
      rect(c, front ? colors[2] : '#985497', cx + x, y, 1, w);
      rect(c, front ? colors[0] : '#db7a9f', cx + x, y);
      rect(c, front ? colors[3] : '#844698', cx + x, y + w + 2);
    }
  };
  ring(false);
  for (let y = -radius; y <= radius; y++) {
    const w = Math.round(Math.sqrt(radius ** 2 - y ** 2));
    const band = Math.min(7, Math.floor(3.75 + (y / radius) * 3.7));
    rect(c, colors[band], cx - w, cy + y, 2 * w + 1);
    if (r() < 0.55) {
      const x = r() * w * 1.3;
      rect(c, colors[Math.max(0, band - 1)], cx - w + x, cy + y, (2 * w - x) * r());
    }
    if (y < 0) rect(c, colors[0], cx - w, cy + y, Math.min(w * 2, 1 - y * 0.05));
    for (let d = 0; d < w / 4; d++) {
      const x = Math.floor(r() * w);
      if (x > 0.55 * w) rect(c, colors[Math.min(7, band + 1)], cx + x, cy + y);
    }
  }
  ring(true);
}

function sky(level: number, title: boolean) {
  return layer(400, 225, (c) => {
    const r = randomSequence(77);
    const colors = palettes[level];
    const g = c.createLinearGradient(0, 0, 0, 179);
    colors.slice(0, 5).forEach((col, i) => g.addColorStop([0, 0.36, 0.66, 0.86, 1][i], col));
    c.fillStyle = g;
    c.fillRect(0, 0, 400, 225);
    for (let i = 0; i < 300; i++) {
      const x = r() * 400,
        y = r() * 147;
      rect(c, ['#8784cd', '#605dab', '#423e92', '#ffdcdd', '#c5bcff'][i % 5], x, y);
      if (i % 32 === 0) sparkle(c, x, y, '#b8bbfa');
    }
    for (const [x, y, s] of [
      [15, 39, 18],
      [185, 37, 27],
      [205, 77, 12],
      [343, 105, 20],
      [83, 20, 11],
    ]) {
      for (let i = 0; i < s; i++) {
        c.globalAlpha = (1 - i / s) * 0.9;
        rect(c, '#aca5ff', x + i, y - i * 0.52, 2);
      }
      c.globalAlpha = 1;
      rect(c, '#ffffff', x, y, 2);
    }
    if (title) planet(c, 304, 63, 46, 0);
    else if (level === 0) planet(c, 264, 80, 34, level);
    else if (level === 1) {
      // A broken sun over the caldera.
      for (let y = -39; y <= 39; y++) {
        const half = Math.round(Math.sqrt(39 ** 2 - y ** 2));
        if (y < 0 || y % 8 > y / 12) rect(c, y < 0 ? '#ffac59' : '#ed643e', 114 - half, 96 + y, half * 2);
      }
    } else if (level === 2) {
      planet(c, 307, 80, 23, level);
      for (let x = 0; x < 400; x++) {
        const h = 40 + Math.round(Math.sin(x * 0.04) * 14 + Math.cos(x * 0.1) * 3);
        const y = 38 + Math.sin(x * 0.026) * 9 + Math.sin(x * 0.08) * 5;
        rect(c, x % 4 ? '#52face17' : '#5af6de2d', x, y, 1, h);
        rect(c, '#64efd42b', x, y + h - 8, 1, 9);
      }
    } else {
      planet(c, 286, 72, 29, level);
      for (let x = 0; x < 400; x += 2) {
        const y = 128 + Math.sin(x * 0.03) * 8;
        rect(c, '#8dff6a22', x, y, 2, 22);
        rect(c, '#d8ff7a18', x, y + 10, 2, 14);
      }
    }
    // Thin ribbons of illuminated cloud.
    for (let i = 0; i < 42; i++) {
      const x = r() * 460 - 60,
        y = 94 + r() * 76;
      for (let k = 0; k < 6; k++) {
        const w = 8 + r() * 40;
        rect(c, y < 125 ? '#e98dc32e' : '#ffc1b94d', x + r() * 32, y + r() * 6, w, 1 + r() * 1.6);
      }
    }
  });
}

function ridge(level: number, depth: number) {
  const r = randomSequence(42 + depth);
  const colors = palettes[level];
  return layer(400, 225, (c) => {
    if (level === 1 && depth === 0) {
      for (const x of [108, 282]) {
        polygon(c, '#8f2336', x - 90, 166, x - 17, 96, x + 8, 96, x + 88, 170, x + 88, 225, x - 90, 225);
        polygon(c, '#5e1934', x + 9, 96, x + 92, 170, x + 22, 179);
        for (const dir of [-1, 1]) {
          let px = x - 4 + dir * 6;
          for (let y = 96; y < 161; y++) {
            px += dir * r() * 1.25;
            rect(c, y < 110 ? '#ff9851' : '#ee4d33', px, y, 3 + r() * 3);
          }
        }
        for (let i = 0; i < 60; i++) {
          const y = r() * 48;
          rect(c, '#43153585', x - 12 + y * 0.5 + r() * 18, 96 - y, r() * 23, 2 + r() * 4);
          rect(c, '#ff803d', x - 21 + r() * 39, 96 - r() * 22);
        }
        rect(c, '#ffc75b', x - 16, 96, 25, 2);
      }
      return;
    }
    if (level === 2 && depth === 0) {
      for (let x = -10; x < 410; x += 19) {
        const peak = 85 + Math.round(r() * 50);
        polygon(c, '#3f81b4', x - 40, 173, x, peak, x + 48, 173, x + 48, 225, x - 40, 225);
        polygon(
          c,
          '#8adcec',
          x - 24,
          peak + 48,
          x,
          peak,
          x + 4,
          peak + 23,
          x,
          peak + 18,
          x - 3,
          peak + 25,
          x - 5,
          peak + 21,
        );
        polygon(c, '#27568a', x + 4, peak + 23, x, peak, x + 42, 173, x + 14, 173);
      }
      return;
    }
    if (level === 3 && depth === 0) {
      for (let x = -8; x < 410; x += 22) {
        const crown = 108 + Math.round(r() * 34);
        const w = 18 + Math.round(r() * 14);
        rect(c, '#194a38', x - 3, crown + 10, 6, 225 - crown);
        polygon(c, '#296e4d', x - w, crown + 16, x - w * 0.5, crown, x + w * 0.5, crown, x + w, crown + 16);
        polygon(c, '#4ca361', x - w * 0.65, crown + 5, x - w * 0.3, crown, x + w * 0.3, crown, x + w * 0.65, crown + 5);
        if (r() > 0.5) rect(c, '#b7ff66', x - 2 + Math.round(r() * 6), crown + 9, 2, 2);
      }
      return;
    }
    let h = 0;
    const heights = Array.from({ length: 40 }, () => {
      h = Math.min(25, Math.max(-24, h + (r() - 0.5) * 40));
      return h;
    });
    for (let x = 0; x < 400; x++) {
      const i = Math.floor(x / 10);
      const height = heights[i] + ((heights[(i + 1) % 40] - heights[i]) * (x % 10)) / 10;
      const y = Math.round(150 + depth * 14 + height + r() * 3);
      rect(c, colors[5 + depth], x, y, 1, 225 - y);
      if (heights[i] < heights[(i + 1) % 40]) rect(c, colors[6 + depth], x, y, 1, 2 + r() * 6);
    }
  });
}

function station(level: number, front: boolean) {
  const r = randomSequence(front ? 82 : 13);
  const colors = palettes[level];
  const dark = colors[front ? 8 : 7],
    light = colors[front ? 7 : 6];
  const glow = colors[9];
  return layer(400, 225, (c) => {
    if (level === 3) {
      let x = 0;
      while (x < 400) {
        const w = 8 + Math.floor(r() * 14);
        const top = Math.round((front ? 132 : 148) - r() * 32);
        rect(c, dark, x, top, w, 225 - top);
        rect(c, light, x, top, 2, 225 - top);
        const canopyW = w + 10 + Math.floor(r() * 14);
        polygon(
          c,
          dark,
          x - canopyW * 0.35,
          top + 12,
          x,
          top - 8,
          x + w,
          top - 8,
          x + w + canopyW * 0.35,
          top + 12,
        );
        polygon(c, light, x - 2, top - 2, x + 2, top - 8, x + w - 2, top - 8, x + w + 2, top - 2);
        for (let v = 0; v < 3; v++) {
          const vx = x - 4 + Math.floor(r() * (w + 8));
          const len = 14 + Math.floor(r() * 34);
          rect(c, dark, vx, top + 10, 2, len);
          if (r() > 0.55) rect(c, r() > 0.7 ? '#ee5ad2' : glow, vx, top + 10 + len, 2, 3);
        }
        x += w + 10 + Math.floor(r() * 18);
      }
      if (front) {
        for (const [vx, vy] of [
          [16, 128],
          [144, 134],
          [268, 124],
          [348, 136],
        ]) {
          for (let k = 0; k < 72 && vx + k < 400; k++) {
            const sag = Math.sin((k / 72) * Math.PI) * 18;
            rect(c, dark, vx + k, vy + sag, 1, 2);
            if (k % 18 === 9) rect(c, glow, vx + k, vy + sag + 2, 2, 2);
          }
        }
      }
      return;
    }
    const tower = (x: number, top: number, w: number) => {
      rect(c, dark, x, top, w, 225 - top);
      rect(c, light, x, top, 2, 225 - top);
      rect(c, dark, x + 2, top - 3, w - 4, 4);
      if (w > 9) {
        rect(c, dark, x + 4, top - 14, 1, 12);
        rect(c, glow, x + 4, top - 15, 1, 2);
        rect(c, dark, x - 2, top + 6, w + 4, 3);
        rect(c, light, x - 2, top + 6, w + 4);
      }
      for (let y = top + 10; y < 210; y += 4) {
        for (let j = 3; j < w - 1; j += 3) {
          if (r() > 0.46) rect(c, r() > 0.86 ? glow : light, x + j, y, 2, 1 + r());
        }
      }
    };
    let x = 0;
    while (x < 400) {
      const w = 5 + Math.floor(r() * 15);
      tower(x, Math.round((front ? 183 : 167) - r() * 25), w);
      x += w + Math.floor(r() * 3);
    }
    if (!front) {
      for (const [x, top, w] of [
        [21, 136, 10],
        [82, 132, 12],
        [220, 112, 12],
        [249, 137, 9],
        [366, 128, 16],
      ]) {
        tower(x, top, w);
        tower(x - 4, top + 24, w + 8);
        rect(c, glow, x + 3, top + 2, w - 5, 2);
      }
    } else {
      for (const [x, y] of [
        [4, 148],
        [182, 151],
        [237, 131],
        [380, 138],
      ]) {
        for (let i = 0; i < 2; i++) {
          rect(c, dark, x + i * 6, y, 2, 85);
          rect(c, glow, x + i * 6, y, 2, 2);
        }
        for (let k = 0; k < 7; k++) {
          rect(c, dark, x - 2, y + k * 7 + 4, 12, 2);
          polygon(
            c,
            dark,
            x + 2,
            y + k * 7 + 4,
            x + 4,
            y + k * 7 + 4,
            x + 7,
            y + k * 7 + 11,
            x + 5,
            y + k * 7 + 11,
          );
        }
        for (let k = 0; k < 56 && x + k < 400; k++) {
          rect(c, dark, x + k, y + 5 + Math.sin((k / 56) * Math.PI) * 11, 1, 1);
          rect(c, dark, x + k, y + 7 + Math.sin((k / 56) * Math.PI) * 16, 1, 2);
        }
      }
    }
  });
}

export function scenery(level: number, title = false) {
  const layers = [
    sky(level, title),
    ridge(level, 0),
    ridge(level, 1),
    station(level, false),
    station(level, true),
  ];
  return (c: Paint, camera: number, t: number) => {
    c.save();
    c.scale(2, 2);
    layers.forEach((img, i) => {
      const offset = Math.round(camera * [0, 0.04, 0.08, 0.14, 0.28][i]) % 400;
      c.drawImage(img, -offset, 0);
      if (offset) c.drawImage(img, 400 - offset, 0);
      if (i === 0) {
        for (let j = 0; j < 32; j++) {
          const x = (j * 117 + 26) % 400,
            y = (j * 61 + 13) % 112;
          if (Math.sin(t * 0.002 + j * 3.3) > 0.86 && (x < 212 || x > 360)) sparkle(c, x, y, '#fff1ef');
        }
      }
    });
    if (!title) {
      rect(c, '#080d3155', 0, 0, 400, 225);
      for (let i = 0; i < 42; i++) {
        const x = (i * 101 + 400 - ((camera * 0.18) % 400) + Math.sin(i + t / 700) * 5) % 400;
        const speed = level === 1 ? -0.03 : level === 3 ? -0.012 : 0.014;
        const y = (i * 75 + ((t * speed) % 200) + 200) % 200;
        const color = ['#dfddff88', '#ff9034', '#eefeff', i % 3 === 0 ? '#ee5ad2cc' : '#b7ff66cc'][level];
        rect(c, color, x, y, level === 3 && i % 4 === 0 ? 2 : 1, level === 2 || level === 3 ? 2 : 1);
      }
    }
    c.restore();
  };
}
