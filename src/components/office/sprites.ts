// Procedural pixel art for the office. Everything is drawn pixel by pixel in code:
// original characters, no external assets.

export const OUTLINE = "#1d1a2f";

export type BuddyId = "scout" | "quill" | "sprout" | "squint" | "pip" | "harvey" | "benjamin" | "gretchen" | "you";
/** Buddies with a desk in the office (Benjamin and Gretchen appear on their own tabs). */
export type DeskBuddy = Exclude<BuddyId, "you" | "benjamin" | "gretchen">;

export const BUDDY_COLORS: Record<BuddyId, { body: string; light: string; dark: string; cheek: string }> = {
  scout: { body: "#4fb7b3", light: "#8fe0d6", dark: "#2c7a78", cheek: "#ff9db0" },
  quill: { body: "#6b74e0", light: "#a9b0ff", dark: "#3f46a3", cheek: "#ff9db0" },
  sprout: { body: "#79c25a", light: "#b6ec8f", dark: "#437a2e", cheek: "#ff9db0" },
  squint: { body: "#f0a04b", light: "#ffd08f", dark: "#a86224", cheek: "#ff7f8e" },
  pip: { body: "#ef7fae", light: "#ffc0d8", dark: "#a8456f", cheek: "#ff5d86" },
  harvey: { body: "#55607f", light: "#8c97ba", dark: "#2b3248", cheek: "#ff9db0" },
  benjamin: { body: "#9b8ad9", light: "#c9bdf5", dark: "#5c4e9e", cheek: "#ff9db0" },
  gretchen: { body: "#e5c35b", light: "#f7e39b", dark: "#9c7f2a", cheek: "#ff8fa3" },
  you: { body: "#f2efe6", light: "#ffffff", dark: "#9a968a", cheek: "#ff9db0" },
};

/** A tiny pixel grid that renders to a canvas. */
export class Pix {
  data: (string | null)[];
  constructor(
    public w: number,
    public h: number,
  ) {
    this.data = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.data[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  toCanvas(): HTMLCanvasElement {
    const cv = document.createElement("canvas");
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext("2d")!;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.data[y * this.w + x];
        if (c) {
          ctx.fillStyle = c;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    return cv;
  }
}

export type BuddyFrame = { squash: 0 | 1; blink: boolean; walk: 0 | 1 | 2 };

export const BUDDY_W = 22;
export const BUDDY_H = 22;

/** A round blob buddy with tiny feet, arms, blinking eyes, blush and an accessory. */
export function drawBuddy(id: BuddyId, f: BuddyFrame): HTMLCanvasElement {
  const p = new Pix(BUDDY_W, BUDDY_H);
  const col = BUDDY_COLORS[id];
  const cx = 10.5;
  const cy = 12 + f.squash * 0.5;
  const rx = 7 + f.squash * 0.4;
  const ry = 6 - f.squash * 0.5;

  // Body mask (ellipse + arm nubs) so the outline wraps everything.
  const mask = (x: number, y: number) => {
    const dx = (x + 0.5 - cx) / rx;
    const dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) return true;
    const armY = Math.round(cy) + 1;
    return (y === armY || y === armY + 1) && (x === 2 || x === 3 || x === 18 || x === 19);
  };
  for (let y = 0; y < BUDDY_H; y++)
    for (let x = 0; x < BUDDY_W; x++) {
      if (!mask(x, y)) continue;
      const edge = !mask(x - 1, y) || !mask(x + 1, y) || !mask(x, y - 1) || !mask(x, y + 1);
      if (edge) p.set(x, y, OUTLINE);
      else if (y + 0.5 < cy - ry * 0.35 && x + 0.5 < cx) p.set(x, y, col.light);
      else p.set(x, y, col.body);
    }

  // Beanie for "you"
  if (id === "you") {
    for (let y = 0; y < BUDDY_H; y++)
      for (let x = 0; x < BUDDY_W; x++) {
        const c = p.get(x, y);
        if (c && c !== OUTLINE && y + 0.5 < cy - ry + 3) p.set(x, y, y + 0.5 > cy - ry + 2 ? "#ffffff" : "#d9534f");
      }
    p.set(10, Math.round(cy - ry) - 1, "#ffffff");
    p.set(11, Math.round(cy - ry) - 1, "#ffffff");
  }

  // Eyes
  const ey = Math.round(cy) - 1;
  for (const ex of [7, 13]) {
    if (f.blink) p.set(ex, ey + 1, OUTLINE);
    else {
      p.set(ex, ey, OUTLINE);
      p.set(ex, ey + 1, OUTLINE);
    }
  }
  // Blush + mouth
  p.set(5, ey + 2, col.cheek);
  p.set(6, ey + 2, col.cheek);
  p.set(15, ey + 2, col.cheek);
  p.set(16, ey + 2, col.cheek);
  p.set(10, ey + 2, OUTLINE);
  p.set(11, ey + 2, OUTLINE);

  // Feet
  const fy = Math.round(cy + ry) - 1;
  const left = f.walk === 1 ? 0 : 1;
  const right = f.walk === 2 ? 0 : 1;
  p.rect(6, fy, 3, 1 + left, col.dark);
  p.rect(13, fy, 3, 1 + right, col.dark);

  // Accessories
  switch (id) {
    case "scout": {
      // Magnifying glass in the right hand
      const gx = 18.5,
        gy = ey - 2.5;
      for (let y = 0; y < BUDDY_H; y++)
        for (let x = 0; x < BUDDY_W; x++) {
          const d = Math.hypot(x + 0.5 - gx, y + 0.5 - gy);
          if (d < 1.7) p.set(x, y, "#c8ecfa");
          else if (d < 2.7) p.set(x, y, "#5c6378");
        }
      p.set(17, ey + 1, "#7a5236");
      p.set(18, ey + 1, "#7a5236");
      break;
    }
    case "quill": {
      // Pencil
      const pts = [
        [17, ey + 2],
        [18, ey + 1],
        [19, ey],
        [20, ey - 1],
      ];
      for (const [x, y] of pts) {
        p.set(x, y, "#f2c94c");
        p.set(x, y - 1, "#d9a92e");
      }
      p.set(16, ey + 3, "#ff8fa3");
      p.set(16, ey + 2, "#ff8fa3");
      p.set(21, ey - 2, OUTLINE);
      p.set(21, ey - 3, "#f6e3b4");
      break;
    }
    case "sprout": {
      const top = Math.round(cy - ry);
      p.set(10, top - 1, "#2f7a3a");
      p.set(10, top - 2, "#2f7a3a");
      p.set(8, top - 3, "#7ed957");
      p.set(9, top - 3, "#7ed957");
      p.set(9, top - 2, "#7ed957");
      p.set(11, top - 3, "#7ed957");
      p.set(12, top - 4, "#7ed957");
      p.set(12, top - 3, "#5fb83f");
      p.set(11, top - 2, "#5fb83f");
      break;
    }
    case "squint": {
      // Monocle on the right eye + raised eyebrow on the left
      for (let y = 0; y < BUDDY_H; y++)
        for (let x = 0; x < BUDDY_W; x++) {
          const d = Math.hypot(x + 0.5 - 13.5, y + 0.5 - (ey + 1));
          if (d >= 1.6 && d < 2.6) p.set(x, y, "#e8c547");
        }
      p.set(15, ey + 3, "#e8c547");
      p.set(16, ey + 4, "#e8c547");
      p.set(6, ey - 2, OUTLINE);
      p.set(7, ey - 3, OUTLINE);
      p.set(8, ey - 3, OUTLINE);
      break;
    }
    case "harvey": {
      // Slicked-back hair, white collar and a sharp red tie
      const top = Math.round(cy - ry);
      for (let x = 6; x <= 15; x++) p.set(x, top + 1, "#2a2433");
      for (let x = 8; x <= 14; x++) p.set(x, top, "#2a2433");
      p.set(15, top, "#2a2433");
      p.set(9, ey + 3, "#ffffff");
      p.set(12, ey + 3, "#ffffff");
      p.set(10, ey + 3, "#d9534f");
      p.set(11, ey + 3, "#d9534f");
      p.set(10, ey + 4, "#b83b38");
      p.set(11, ey + 4, "#d9534f");
      p.set(10, ey + 5, "#d9534f");
      p.set(11, ey + 5, "#b83b38");
      break;
    }
    case "benjamin": {
      // Big round glasses: the tech guy who finds things
      for (const gx of [7, 13]) {
        p.set(gx - 1, ey, OUTLINE);
        p.set(gx + 1, ey, OUTLINE);
        p.set(gx - 1, ey + 1, OUTLINE);
        p.set(gx + 1, ey + 1, OUTLINE);
        p.set(gx, ey - 1, OUTLINE);
        p.set(gx, ey + 2, OUTLINE);
      }
      p.set(9, ey, OUTLINE);
      p.set(10, ey, OUTLINE);
      p.set(11, ey, OUTLINE);
      break;
    }
    case "gretchen": {
      // Hair bun and a pen behind the ear: the assistant who gets it filed
      const top = Math.round(cy - ry);
      p.rect(9, top - 3, 4, 3, "#7a4a2a");
      p.rect(10, top - 4, 2, 1, "#7a4a2a");
      p.set(17, ey - 2, "#d9534f");
      p.set(18, ey - 3, "#d9534f");
      break;
    }
    case "pip": {
      // Clipboard held in front
      p.rect(1, ey + 1, 6, 8, "#9a6a3a");
      p.rect(2, ey + 2, 4, 6, "#fdfdf7");
      p.set(3, ey + 3, "#9aa0b5");
      p.set(4, ey + 3, "#9aa0b5");
      p.set(3, ey + 5, "#9aa0b5");
      p.set(4, ey + 5, "#9aa0b5");
      p.set(3, ey, "#c0c4d0");
      p.set(4, ey, "#c0c4d0");
      break;
    }
  }
  return p.toCanvas();
}

export const DESK_W = 40;
export const DESK_H = 30;

export function drawDesk(screen: 0 | 1 | 2): HTMLCanvasElement {
  const p = new Pix(DESK_W, DESK_H);
  // Monitor
  p.rect(2, 0, 14, 10, OUTLINE);
  p.rect(3, 1, 12, 8, "#d6d6d6");
  p.rect(4, 2, 10, 6, "#24402f");
  if (screen) {
    for (let r = 0; r < 3; r++) {
      const len = [7, 5, 8][(r + screen) % 3];
      p.rect(5, 3 + r * 2 - (r === 2 ? 1 : 0), len, 1, "#7fe08a");
    }
  }
  p.rect(8, 10, 2, 2, "#8b8b8b");
  // Top
  p.rect(0, 12, DESK_W, 8, "#c98b55");
  p.rect(0, 12, DESK_W, 1, "#e0a670");
  p.rect(0, 19, DESK_W, 1, "#8a5a32");
  // Front
  p.rect(0, 20, DESK_W, 10, "#a8703f");
  p.rect(0, 29, DESK_W, 1, "#6b4424");
  p.rect(0, 20, 1, 10, "#6b4424");
  p.rect(DESK_W - 1, 20, 1, 10, "#6b4424");
  p.rect(26, 22, 11, 6, "#6b4424");
  p.rect(27, 23, 9, 4, "#b77c48");
  p.rect(30, 24, 3, 1, "#f2d27a");
  return p.toCanvas();
}

export const PAPER_W = 8;
export const PAPER_H = 10;
export function drawPaper(): HTMLCanvasElement {
  const p = new Pix(PAPER_W, PAPER_H);
  p.rect(0, 0, 8, 10, OUTLINE);
  p.rect(1, 1, 6, 8, "#fdfdf7");
  for (const y of [2, 4, 6]) p.rect(2, y, y === 6 ? 2 : 4, 1, "#9aa0b5");
  p.set(6, 1, "#d9534f");
  return p.toCanvas();
}

export const MACHINE_W = 30;
export const MACHINE_H = 36;
/** The intake scanner (Parser). */
export function drawMachine(on: 0 | 1): HTMLCanvasElement {
  const p = new Pix(MACHINE_W, MACHINE_H);
  p.rect(0, 2, 30, 34, OUTLINE);
  p.rect(1, 3, 28, 32, "#9aa3b5");
  p.rect(1, 3, 28, 2, "#c4cbd9");
  p.rect(4, 0, 22, 4, OUTLINE);
  p.rect(5, 1, 20, 2, "#e8ebf2");
  p.rect(4, 8, 14, 9, OUTLINE);
  p.rect(5, 9, 12, 7, on ? "#7fe08a" : "#2b4a37");
  if (on) for (const y of [10, 12, 14]) p.rect(6, y, on && y === 12 ? 6 : 9, 1, "#24402f");
  p.rect(21, 9, 4, 3, on ? "#ff6b6b" : "#6b2b2b");
  p.rect(21, 14, 4, 3, "#f2d27a");
  p.rect(4, 22, 22, 3, OUTLINE);
  p.rect(5, 23, 20, 1, "#5c6378");
  p.rect(1, 33, 28, 2, "#6c7487");
  return p.toCanvas();
}

export function drawPlant(): HTMLCanvasElement {
  const p = new Pix(16, 24);
  const leaf = ["#5fb83f", "#7ed957", "#3f8f2c"];
  const pts = [
    [7, 1], [8, 2], [6, 3], [9, 3], [5, 4], [10, 4], [7, 4], [4, 6], [11, 6], [6, 6], [9, 6], [3, 8], [12, 8],
    [5, 8], [8, 8], [10, 9], [6, 10], [4, 10], [11, 10], [8, 11], [7, 12],
  ];
  pts.forEach(([x, y], i) => {
    p.rect(x, y, 2, 2, leaf[i % 3]);
  });
  p.rect(3, 14, 10, 10, OUTLINE);
  p.rect(4, 15, 8, 8, "#c45f3c");
  p.rect(4, 15, 8, 2, "#de7a52");
  return p.toCanvas();
}

export function drawCooler(): HTMLCanvasElement {
  const p = new Pix(16, 32);
  p.rect(3, 0, 10, 12, OUTLINE);
  p.rect(4, 1, 8, 10, "#9fd8f2");
  p.rect(5, 2, 2, 7, "#d6f1fb");
  p.rect(1, 12, 14, 20, OUTLINE);
  p.rect(2, 13, 12, 18, "#e8ebf2");
  p.rect(6, 17, 4, 2, "#5c6378");
  p.rect(2, 28, 12, 3, "#c4cbd9");
  return p.toCanvas();
}

// ---------- Room background ----------

export const ROOM_W = 256;
export const ROOM_H = 160;
export const WALL_H = 40;

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function drawRoom(): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = ROOM_W;
  cv.height = ROOM_H;
  const c = cv.getContext("2d")!;
  const fill = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const rand = rng(7);

  // Floor tiles
  for (let ty = WALL_H; ty < ROOM_H; ty += 16)
    for (let tx = 0; tx < ROOM_W; tx += 16) {
      const odd = ((tx + ty) / 16) % 2 === 0;
      fill(tx, ty, 16, 16, odd ? "#eadfbb" : "#e2d4a9");
      fill(tx, ty, 16, 1, "#d2c294");
      fill(tx, ty, 1, 16, "#d2c294");
    }

  // Wall
  fill(0, 0, ROOM_W, WALL_H, "#8fb3d9");
  for (let x = 0; x < ROOM_W; x += 8) fill(x, 4, 2, WALL_H - 12, "#86aad1");
  fill(0, 0, ROOM_W, 4, "#5d7fa8");
  fill(0, WALL_H - 8, ROOM_W, 8, "#6d4c3d");
  fill(0, WALL_H - 8, ROOM_W, 1, "#8a6450");
  fill(0, WALL_H, ROOM_W, 2, "#c9b98c");

  // Windows
  for (const wx of [40, 214]) {
    fill(wx, 6, 38, 22, OUTLINE);
    fill(wx + 1, 7, 36, 20, "#f4f1e8");
    for (const px of [wx + 3, wx + 20]) {
      fill(px, 9, 15, 16, "#a9dcff");
      fill(px, 9, 15, 5, "#c7e9ff");
      fill(px + 3, 17, 2, 2, "#ffffff");
      fill(px + 5, 15, 2, 2, "#ffffff");
    }
    fill(wx - 2, 27, 42, 3, "#f4f1e8");
    fill(wx - 2, 30, 42, 1, OUTLINE);
  }

  // Bookshelves
  for (const sx of [2, 176]) {
    fill(sx, 4, 34, WALL_H - 4, OUTLINE);
    fill(sx + 1, 5, 32, WALL_H - 6, "#7a5236");
    for (const sy of [6, 20]) {
      let bx = sx + 3;
      while (bx < sx + 30) {
        const w = 2 + Math.floor(rand() * 3);
        const h = 9 + Math.floor(rand() * 3);
        const colors = ["#d9534f", "#4fb7b3", "#f2c94c", "#6b74e0", "#79c25a", "#ef7fae", "#f4f1e8"];
        fill(bx, sy + 12 - h, w, h, colors[Math.floor(rand() * colors.length)]);
        bx += w + (rand() < 0.2 ? 2 : 0);
      }
      fill(sx + 1, sy + 12, 32, 2, "#5a3a24");
    }
  }

  // HQ banner board (text is an HTML overlay)
  fill(90, 7, 76, 20, OUTLINE);
  fill(91, 8, 74, 18, "#2f3b52");
  fill(91, 8, 74, 1, "#46557a");

  // Rug by your spot
  fill(2, 112, 40, 44, OUTLINE);
  fill(3, 113, 38, 42, "#c55a5a");
  fill(6, 116, 32, 36, "#e8b04a");
  fill(8, 118, 28, 32, "#c55a5a");
  for (let x = 11; x < 34; x += 7) fill(x, 146, 4, 2, "#e8b04a");

  return cv;
}
