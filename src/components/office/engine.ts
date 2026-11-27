import * as THREE from "three";
import {
  BUDDY_H,
  BUDDY_W,
  DESK_H,
  DESK_W,
  MACHINE_H,
  MACHINE_W,
  PAPER_H,
  PAPER_W,
  ROOM_H,
  ROOM_W,
  drawBuddy,
  drawDesk,
  drawMachine,
  drawPaper,
  drawPlant,
  drawRoom,
  type DeskBuddy,
} from "./sprites";

/** Everything that can hold the CV: the five buddies, you, and the intake scanner. */
export type Spot = DeskBuddy | "you" | "parser";
type Pt = { x: number; y: number };

/** Who lives in the office: the desk buddies and you. */
export type OfficeId = DeskBuddy | "you";

// ----- Layout (scene pixels, y down; sprite positions are top-left) -----

export const DESKS: Record<DeskBuddy, Pt> = {
  scout: { x: 44, y: 50 },
  quill: { x: 116, y: 50 },
  sprout: { x: 188, y: 50 },
  squint: { x: 116, y: 116 },
  pip: { x: 188, y: 116 },
  harvey: { x: 46, y: 116 },
};
const BOTTOM_ROW = new Set(["squint", "pip"]);
export const YOU_HOME: Pt = { x: 10, y: 122 };
export const MACHINE_POS: Pt = { x: 6, y: 46 };
const CORRIDOR_Y = 84;

const seatOf = (id: DeskBuddy): Pt => ({ x: DESKS[id].x + 17, y: DESKS[id].y - 9 });
const sideOf = (id: DeskBuddy): Pt => ({ x: DESKS[id].x + DESK_W + 2, y: DESKS[id].y - 9 });

export function homeOf(id: OfficeId): Pt {
  return id === "you" ? YOU_HOME : seatOf(id);
}

/** Where a walker stands to hand something to a spot. */
function dropPoint(spot: Spot): Pt {
  if (spot === "parser") return { x: MACHINE_POS.x + 4, y: CORRIDOR_Y };
  if (spot === "you") return { x: YOU_HOME.x + 22, y: YOU_HOME.y };
  const d = DESKS[spot];
  // Bottom-row desks are approached from their left side; top-row desks from the front.
  if (BOTTOM_ROW.has(spot)) return { x: d.x - 23, y: d.y + 4 };
  return { x: d.x + 9, y: CORRIDOR_Y };
}

/** Where the paper rests when it's at a spot. */
export function paperRest(spot: Spot): Pt {
  if (spot === "parser") return { x: MACHINE_POS.x + 11, y: MACHINE_POS.y - 4 };
  if (spot === "you") return { x: YOU_HOME.x + 18, y: YOU_HOME.y + 8 };
  const d = DESKS[spot];
  return { x: d.x + 4, y: d.y + 12 };
}

/** Simple Manhattan route through the corridor below the top row of desks. */
function route(from: Pt, fromSeat: DeskBuddy | null, to: Pt, toSeat: DeskBuddy | null): Pt[] {
  const pts: Pt[] = [];
  let cur = from;
  if (fromSeat) {
    cur = sideOf(fromSeat);
    pts.push(cur);
  }
  const target = toSeat ? sideOf(toSeat) : to;
  if (Math.abs(cur.y - target.y) > 2 || Math.abs(cur.x - target.x) > 2) {
    pts.push({ x: cur.x, y: CORRIDOR_Y }, { x: target.x, y: CORRIDOR_Y }, target);
  }
  if (toSeat) pts.push(to);
  return pts;
}

// ----- three.js helpers -----

function texture(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class Sprite2D {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  constructor(
    public w: number,
    public h: number,
    map: THREE.Texture,
  ) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false }),
    );
  }
  /** Top-left in scene pixels (y down). Sorted by the bottom edge so lower things draw in front. */
  place(x: number, y: number, layerBias = 0) {
    this.mesh.position.set(Math.round(x) + this.w / 2, -(Math.round(y) + this.h / 2), 0);
    this.mesh.renderOrder = Math.round((y + this.h) * 10) + layerBias;
  }
  setMap(map: THREE.Texture) {
    if (this.mesh.material.map !== map) {
      this.mesh.material.map = map;
      this.mesh.material.needsUpdate = true;
    }
  }
  flip(left: boolean) {
    this.mesh.scale.x = left ? -1 : 1;
  }
}

type Task =
  | { kind: "walk"; path: Pt[] }
  | { kind: "pickup"; from: Spot }
  | { kind: "drop"; to: Spot }
  | { kind: "call"; fn: () => void };

class Walker {
  sprite: Sprite2D;
  pos: Pt;
  tasks: Task[] = [];
  carrying: Sprite2D | null = null;
  working = false;
  facingLeft = false;
  private t = Math.random() * 10;
  private nextBlink = 1 + Math.random() * 3;
  private blinkUntil = 0;

  constructor(
    public id: OfficeId,
    private frames: { idle0: THREE.Texture; idle1: THREE.Texture; blink: THREE.Texture; walk1: THREE.Texture; walk2: THREE.Texture },
  ) {
    this.sprite = new Sprite2D(BUDDY_W, BUDDY_H, frames.idle0);
    this.pos = { ...homeOf(id) };
  }

  get busy() {
    return this.tasks.length > 0;
  }

  update(dt: number, speed: number, office: Office, reduced: boolean) {
    this.t += dt;
    let moving = false;
    // Run tasks
    while (this.tasks.length) {
      const task = this.tasks[0];
      if (task.kind === "walk") {
        if (!task.path.length) {
          this.tasks.shift();
          continue;
        }
        const target = task.path[0];
        const dx = target.x - this.pos.x;
        const dy = target.y - this.pos.y;
        const dist = Math.hypot(dx, dy);
        const step = reduced ? Infinity : speed * dt;
        if (dist <= step) {
          this.pos = { ...target };
          task.path.shift();
          if (reduced) continue;
        } else {
          this.pos.x += (dx / dist) * step;
          this.pos.y += (dy / dist) * step;
          if (Math.abs(dx) > 0.5) this.facingLeft = dx < 0;
          moving = true;
        }
        break;
      }
      this.tasks.shift();
      if (task.kind === "pickup") this.carrying = office.takePaper(task.from);
      else if (task.kind === "drop") {
        if (this.carrying) office.putPaper(task.to, this.carrying);
        this.carrying = null;
      } else task.fn();
    }

    // Animation frame
    if (this.t > this.nextBlink) {
      this.blinkUntil = this.t + 0.14;
      this.nextBlink = this.t + 2 + Math.random() * 3.5;
    }
    let map: THREE.Texture;
    if (moving) map = Math.floor(this.t * 8) % 2 ? this.frames.walk1 : this.frames.walk2;
    else if (!reduced && this.t < this.blinkUntil) map = this.frames.blink;
    else if (reduced) map = this.frames.idle0;
    else map = Math.floor(this.t * (this.working ? 6 : 1.4)) % 2 ? this.frames.idle1 : this.frames.idle0;
    this.sprite.setMap(map);
    this.sprite.flip(this.facingLeft);

    const bob = !reduced && this.working && !moving ? -Math.abs(Math.sin(this.t * 9)) * 2 : 0;
    const seated = !moving && this.id !== "you" && Math.abs(this.pos.y - homeOf(this.id).y) < 1 && Math.abs(this.pos.x - homeOf(this.id).x) < 1;
    // Seated buddies sit behind their desk; walkers are sorted by their feet.
    this.sprite.place(this.pos.x, this.pos.y + bob, seated ? -5 : 0);
    if (seated) this.sprite.mesh.renderOrder = Math.round((this.pos.y + 20) * 10);
    if (this.carrying) this.carrying.place(this.pos.x + 7, this.pos.y - 9 + bob, 1000);
  }
}

/** The pixel office scene. Plain TS; React drives it through the public methods. */
export class Office {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, ROOM_W, 0, -ROOM_H, -10, 10);
  private walkers = new Map<OfficeId, Walker>();
  private desks = new Map<string, { sprite: Sprite2D; screens: THREE.Texture[] }>();
  private machine: { sprite: Sprite2D; on: THREE.Texture; off: THREE.Texture };
  private papers = new Map<Spot, Sprite2D>();
  private paperTex: THREE.Texture;
  private busyMachine = false;
  private raf = 0;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private time = 0;
  reduced = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(ROOM_W, ROOM_H, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const add = (s: Sprite2D) => this.scene.add(s.mesh);

    const room = new Sprite2D(ROOM_W, ROOM_H, texture(drawRoom()));
    room.place(0, 0);
    room.mesh.renderOrder = -100000;
    add(room);

    const screens = [0, 1, 2].map((i) => texture(drawDesk(i as 0 | 1 | 2)));
    for (const [id, pos] of Object.entries(DESKS)) {
      const s = new Sprite2D(DESK_W, DESK_H, screens[0]);
      s.place(pos.x, pos.y);
      add(s);
      this.desks.set(id, { sprite: s, screens });
    }

    const mOn = texture(drawMachine(1));
    const mOff = texture(drawMachine(0));
    const m = new Sprite2D(MACHINE_W, MACHINE_H, mOff);
    m.place(MACHINE_POS.x, MACHINE_POS.y);
    add(m);
    this.machine = { sprite: m, on: mOn, off: mOff };

    const plantTex = texture(drawPlant());
    for (const [x, y] of [[238, 132]]) {
      const s = new Sprite2D(16, 24, plantTex);
      s.place(x, y);
      add(s);
    }

    this.paperTex = texture(drawPaper());

    for (const id of ["scout", "quill", "sprout", "squint", "pip", "harvey", "you"] as OfficeId[]) {
      const frames = {
        idle0: texture(drawBuddy(id, { squash: 0, blink: false, walk: 0 })),
        idle1: texture(drawBuddy(id, { squash: 1, blink: false, walk: 0 })),
        blink: texture(drawBuddy(id, { squash: 0, blink: true, walk: 0 })),
        walk1: texture(drawBuddy(id, { squash: 0, blink: false, walk: 1 })),
        walk2: texture(drawBuddy(id, { squash: 0, blink: false, walk: 2 })),
      };
      const w = new Walker(id, frames);
      this.walkers.set(id, w);
      add(w.sprite);
    }

    this.reset();
    this.raf = requestAnimationFrame(this.frame);
    // Browsers pause requestAnimationFrame in background tabs; keep the office ticking anyway.
    this.watchdog = setInterval(() => {
      if (performance.now() - this.last > 250) this.tick(performance.now());
    }, 200);
  }

  private frame = (now: number) => {
    this.tick(now);
    this.raf = requestAnimationFrame(this.frame);
  };

  private tick(now: number) {
    // Catch up after pauses (up to 3s), in small steps so walkers don't skip corners.
    let remaining = this.last ? Math.min(3, (now - this.last) / 1000) : 0;
    this.last = now;
    while (remaining > 0) {
      const dt = Math.min(0.05, remaining);
      remaining -= dt;
      this.step(dt);
    }
    this.render();
  }

  private step(dt: number) {
    this.time += dt;
    for (const w of this.walkers.values()) {
      // Fall-behind boost: a long queue of errands means hurry up.
      const walks = w.tasks.filter((t) => t.kind === "walk").length;
      w.update(dt, walks > 4 ? 160 : walks > 2 ? 110 : 70, this, this.reduced);
    }
  }

  private render() {
    for (const [id, d] of this.desks) {
      const working = this.walkers.get(id as OfficeId)?.working;
      d.sprite.setMap(working ? d.screens[1 + (Math.floor(this.time * 4) % 2)] : d.screens[0]);
    }
    this.machine.sprite.setMap(this.busyMachine && Math.floor(this.time * 4) % 2 ? this.machine.on : this.busyMachine ? this.machine.on : this.machine.off);
    this.renderer.render(this.scene, this.camera);
  }

  // ----- paper bookkeeping -----

  private newPaper() {
    const s = new Sprite2D(PAPER_W, PAPER_H, this.paperTex);
    this.scene.add(s.mesh);
    return s;
  }

  /** Takes the paper from a spot (or a fresh copy if the spot keeps its own). */
  takePaper(from: Spot): Sprite2D {
    const existing = this.papers.get(from);
    if (existing) {
      this.papers.delete(from);
      return existing;
    }
    return this.newPaper();
  }

  putPaper(to: Spot, paper: Sprite2D) {
    const old = this.papers.get(to);
    if (old) this.scene.remove(old.mesh);
    if (to === "parser") {
      this.scene.remove(paper.mesh);
      return;
    }
    const r = paperRest(to);
    paper.place(r.x, r.y, to === "you" ? 500 : 30);
    if (to !== "you") paper.mesh.renderOrder = Math.round((DESKS[to].y + DESK_H) * 10) + 30;
    this.papers.set(to, paper);
  }

  // ----- public API -----

  reset() {
    for (const p of this.papers.values()) this.scene.remove(p.mesh);
    this.papers.clear();
    for (const w of this.walkers.values()) {
      w.tasks = [];
      if (w.carrying) this.scene.remove(w.carrying.mesh);
      w.carrying = null;
      w.working = false;
      w.pos = { ...homeOf(w.id) };
    }
    this.busyMachine = false;
    this.putPaper("you", this.newPaper());
  }

  setWorking(spot: Spot, working: boolean) {
    if (spot === "parser") this.busyMachine = working;
    else this.walkers.get(spot)!.working = working;
  }

  /**
   * Hand the CV from one spot to another. A buddy walks it over; when it comes from the
   * scanner, the receiving buddy fetches it. Copies are made for parallel hand-offs.
   */
  deliver(from: Spot, to: Spot, keepCopy = false, then?: () => void) {
    if (from === to) return then?.();
    const courierId: OfficeId = from === "parser" ? (to as OfficeId) : (from as OfficeId);
    const courier = this.walkers.get(courierId)!;
    const fromSeat = courierId === "you" ? null : (courierId as DeskBuddy);
    // Start wherever the queue will leave the courier (its home).
    const home = homeOf(courierId);
    const tasks: Task[] = [];

    if (from === "parser") {
      // Receiver walks to the scanner, picks up, walks back, puts it on its own desk.
      const at = dropPoint("parser");
      tasks.push({ kind: "walk", path: route(home, fromSeat, at, null) });
      tasks.push({ kind: "pickup", from: "parser" });
      tasks.push({ kind: "walk", path: route(at, null, home, fromSeat) });
      tasks.push({ kind: "drop", to });
    } else {
      const at = dropPoint(to);
      tasks.push({ kind: "call", fn: () => (courier.carrying = keepCopy ? this.newPaper() : this.takePaper(from)) });
      tasks.push({ kind: "walk", path: route(home, fromSeat, at, null) });
      tasks.push({ kind: "drop", to });
      tasks.push({ kind: "walk", path: route(at, null, home, fromSeat) });
    }
    if (then) tasks.push({ kind: "call", fn: then });
    courier.tasks.push(...tasks);
  }

  /** A buddy walks over to you (e.g. with questions), waits, then goes back. */
  visitYou(id: OfficeId, onArrive: () => void) {
    if (id === "you") return onArrive();
    const w = this.walkers.get(id)!;
    const seat = id as DeskBuddy;
    const at = dropPoint("you");
    w.tasks.push({ kind: "walk", path: route(homeOf(id), seat, at, null) }, { kind: "call", fn: onArrive });
  }

  sendHome(id: OfficeId) {
    if (id === "you") return;
    const w = this.walkers.get(id)!;
    const seat = id as DeskBuddy;
    w.tasks.push({ kind: "walk", path: route({ ...w.pos }, null, homeOf(id), seat) });
  }

  /** Current top-left position of every walker (for HTML overlays that follow them). */
  positions(): Record<OfficeId, Pt> {
    const out = {} as Record<OfficeId, Pt>;
    for (const [id, w] of this.walkers) out[id] = { x: w.pos.x, y: w.pos.y };
    return out;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    if (this.watchdog) clearInterval(this.watchdog);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.MeshBasicMaterial).map?.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.renderer.dispose();
  }
}
