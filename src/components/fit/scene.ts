/**
 * Fit Studio's 3D figure, drawn with three.js (loaded only when a buyer opens Fit Studio).
 * A plain figure built from the body numbers, the piece drawn over it from its measured size, and a red ring
 * where each flaw sits. It is a model of a body like the buyer's, never a picture of them, and the page says so.
 */
import * as THREE from "three";
import type { Body, FitResult, FlawOnYou } from "@/lib/fit";

const FLAW_RED = 0xd92d20;
const TAU = Math.PI * 2;
// circumferences become an ellipse a little wider than deep, like a body seen from above
const SX = 1.15;
const SZ = 0.85;

type Profile = [number, number][]; // [y, radius] from bottom to top

function bodyProfile(b: Body): Profile {
  const H = b.heightCm;
  const r = (c: number) => c / TAU;
  return [
    [0.47 * H, r(b.hip) * 0.92],
    [0.52 * H, r(b.hip)],
    [0.61 * H, r(b.waist)],
    [0.71 * H, r(b.chest)],
    [0.755 * H, r(b.chest) * 0.97],
    [0.785 * H, (b.shoulder / 2) * 0.9 / SX],
    [0.805 * H, (b.shoulder / 2) * 0.72 / SX],
    [0.818 * H, 0.05 * H],
    [0.835 * H, 0.036 * H],
    [0.865 * H, 0.033 * H],
  ];
}

function radiusAt(profile: Profile, y: number): number {
  if (y <= profile[0]![0]) return profile[0]![1];
  for (let i = 1; i < profile.length; i++) {
    const [y1, r1] = profile[i]!;
    const [y0, r0] = profile[i - 1]!;
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return profile[profile.length - 1]![1];
}

function lathe(profile: Profile, material: THREE.Material): THREE.Mesh {
  const pts = profile.map(([y, r]) => new THREE.Vector2(Math.max(r, 0.5), y));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), material);
  mesh.scale.set(SX, 1, SZ);
  return mesh;
}

function limb(from: THREE.Vector3, to: THREE.Vector3, rTop: number, rBottom: number, material: THREE.Material): THREE.Mesh {
  const len = from.distanceTo(to);
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, 24, 1, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
  return mesh;
}

export type Built = { scene: THREE.Scene; figure: THREE.Group; target: THREE.Vector3; height: number; dispose(): void };

export function buildScene(fit: FitResult, garmentColor: string): Built {
  const b = fit.body;
  const H = b.heightCm;
  const g = fit.garment;
  const kind = ["jeans", "trousers", "joggers", "skirt"].includes(fit.category) ? "bottom" : fit.category === "dress" ? "dress" : "top";
  const scene = new THREE.Scene();
  const figure = new THREE.Group();
  scene.add(figure);
  const disposables: { dispose(): void }[] = [];
  const mat = (color: number | string, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...extra });
    disposables.push(m);
    return m;
  };
  const skin = mat(0xc9a184);
  const cloth = mat(garmentColor);
  const cloth2 = mat(new THREE.Color(garmentColor).multiplyScalar(0.92).getStyle());

  // body
  const profile = bodyProfile(b);
  figure.add(lathe(profile, skin));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.062 * H, 32, 24), skin);
  head.scale.set(0.86, 1.1, 0.95);
  head.position.set(0, H - 0.068 * H, 0);
  figure.add(head);
  const shoulderY = 0.8 * H;
  const sx = (b.shoulder / 2) * 0.98;
  const armLen = 0.36 * H;
  const armR = Math.max(3.6, b.chest / 26);
  const arms: Record<"left" | "right", { from: THREE.Vector3; to: THREE.Vector3 }> = {
    left: { from: new THREE.Vector3(sx, shoulderY - 2, 0), to: new THREE.Vector3(sx + 0.09 * armLen, shoulderY - 2 - armLen, 0) },
    right: { from: new THREE.Vector3(-sx, shoulderY - 2, 0), to: new THREE.Vector3(-sx - 0.09 * armLen, shoulderY - 2 - armLen, 0) },
  };
  for (const a of Object.values(arms)) {
    figure.add(limb(a.from, a.to, armR, armR * 0.62, skin));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.95, 16, 12), skin);
    hand.scale.set(0.8, 1.35, 0.55);
    hand.position.copy(a.to).add(new THREE.Vector3(0, -armR * 0.9, 0));
    figure.add(hand);
  }
  const hipY = 0.5 * H;
  const legR = b.thigh / TAU;
  const legX = (b.hip / TAU) * SX * 0.48;
  const legs: Record<"left" | "right", { from: THREE.Vector3; to: THREE.Vector3 }> = {
    left: { from: new THREE.Vector3(legX, hipY, 0), to: new THREE.Vector3(legX * 0.8, 3, 0) },
    right: { from: new THREE.Vector3(-legX, hipY, 0), to: new THREE.Vector3(-legX * 0.8, 3, 0) },
  };
  for (const l of Object.values(legs)) figure.add(limb(l.from, l.to, legR, legR * 0.42, skin));

  // the piece, from its measured size; never smaller than the body under it
  const marks: THREE.Object3D[] = [];
  let garmentTop = shoulderY;
  let garmentBottom = hipY;
  if (kind !== "bottom") {
    const length = g.length ?? (kind === "dress" ? 0.5 * H : 0.4 * H);
    const top = shoulderY + 1.5;
    const bottom = Math.max(4, top - length);
    garmentTop = top;
    garmentBottom = bottom;
    const chestR = (g.chest ?? b.chest + 10) / TAU;
    const shoulderR = ((g.shoulder ?? b.shoulder) / 2) * 0.9 / SX;
    const pts: Profile = [];
    // up to the armpit the piece hangs straight (or flares, for a dress); above it, it follows the shoulder slope to the collar
    const armpit = 0.755 * H;
    const slopeTop = top - 5;
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const y = bottom + ((armpit - bottom) * i) / steps;
      const flare = kind === "dress" && y < hipY ? 1 + ((hipY - y) / H) * 0.9 : 1;
      pts.push([y, Math.max(radiusAt(profile, y) + 0.9, chestR * flare)]);
    }
    const shoulderEdge = Math.max(shoulderR, radiusAt(profile, slopeTop) + 0.9);
    pts.push([(armpit + slopeTop) / 2, Math.max(radiusAt(profile, (armpit + slopeTop) / 2) + 0.9, (chestR + shoulderEdge) / 2)]);
    pts.push([slopeTop, shoulderEdge]);
    pts.push([top - 2.5, shoulderEdge * 0.8]);
    pts.push([top - 0.8, shoulderEdge * 0.55]);
    pts.push([top, 0.05 * H + 0.8], [top + 1.2, 0.045 * H]);
    figure.add(lathe(pts, cloth));
    // sleeves
    const sleeveLen = g.sleeve ?? (fit.category === "tee" ? 20 : fit.category === "top" || kind === "dress" ? 0 : 0.33 * H);
    if (sleeveLen > 2) {
      for (const a of Object.values(arms)) {
        const dir = a.to.clone().sub(a.from).normalize();
        const end = a.from.clone().add(dir.multiplyScalar(Math.min(sleeveLen, armLen + 2)));
        figure.add(limb(a.from.clone().add(new THREE.Vector3(0, 1, 0)), end, armR + 2.4, armR * 0.8 + 1.6, cloth2));
      }
    }
  } else {
    const waistY = 0.6 * H;
    const inseam = g.inseam ?? 0.45 * H;
    const legGarmentR = Math.max(legR + 1.2, (g.thigh ?? b.thigh + 6) / TAU);
    garmentTop = waistY;
    garmentBottom = Math.max(1, hipY - inseam);
    const waistR = Math.max((g.waist ?? b.waist) / TAU, b.waist / TAU + 0.5);
    figure.add(lathe([[hipY - 6, (b.hip / TAU) + 1.2], [hipY, (b.hip / TAU) + 1.5], [waistY, waistR + 0.6]], cloth));
    for (const l of Object.values(legs)) {
      const dir = l.to.clone().sub(l.from).normalize();
      const end = l.from.clone().add(dir.multiplyScalar(Math.min(inseam, l.from.distanceTo(l.to) + 2)));
      figure.add(limb(l.from.clone().add(new THREE.Vector3(0, 2, 0)), end, legGarmentR, Math.max(legR * 0.5 + 1.5, legGarmentR * 0.72), cloth2));
    }
  }

  // flaw rings, numbered to match the list under the figure
  const ringGeo = new THREE.TorusGeometry(2.6, 0.55, 12, 40);
  const dotGeo = new THREE.SphereGeometry(0.9, 12, 12);
  disposables.push(ringGeo, dotGeo);
  for (const f of fit.flaws) {
    const p = flawPoint(f, { profile, garmentTop, garmentBottom, arms, legs, armR, legR, H, g, b });
    const inside = f.visibility === "hidden";
    const m = mat(FLAW_RED, { roughness: 0.5, transparent: inside, opacity: inside ? 0.55 : 1, depthTest: !inside });
    const ring = new THREE.Mesh(ringGeo, m);
    const dot = new THREE.Mesh(dotGeo, m);
    const holder = new THREE.Group();
    holder.add(ring, dot);
    holder.position.copy(p.pos);
    holder.lookAt(p.pos.clone().add(p.normal));
    holder.renderOrder = 10;
    figure.add(holder);
    marks.push(holder);
  }

  const groundMat = mat(0x0d100e, { transparent: true, opacity: 0.12 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.16 * H, 40), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.2;
  scene.add(ground);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8dccf, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(60, 220, 160);
  scene.add(key);

  const target = new THREE.Vector3(0, H * 0.52, 0);
  return {
    scene, figure, target, height: H,
    dispose() {
      scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      disposables.forEach((d) => d.dispose());
    },
  };
}

type Ctx = {
  profile: Profile; garmentTop: number; garmentBottom: number; armR: number; legR: number; H: number;
  arms: Record<"left" | "right", { from: THREE.Vector3; to: THREE.Vector3 }>;
  legs: Record<"left" | "right", { from: THREE.Vector3; to: THREE.Vector3 }>;
  g: Record<string, number>; b: Body;
};

/** A point on the garment's surface for a flaw, and the direction facing out from it. */
export function flawPoint(f: FlawOnYou, c: Ctx): { pos: THREE.Vector3; normal: THREE.Vector3 } {
  const th = (f.theta * Math.PI) / 180;
  const out = new THREE.Vector3(Math.sin(th) * SX, 0, Math.cos(th) * SZ).normalize();
  const side = f.part.endsWith("left") ? "left" : "right";
  if (f.part.startsWith("sleeve") || f.part.startsWith("leg")) {
    const seg = f.part.startsWith("sleeve") ? c.arms[side] : c.legs[side];
    const r = (f.part.startsWith("sleeve") ? c.armR + 2.6 : Math.max(c.legR + 1.4, (c.g.thigh ?? c.b.thigh) / TAU)) + 0.4;
    // h runs from the cuff or ankle (0) up to the shoulder or hip (1)
    const along = seg.to.clone().lerp(seg.from, Math.max(0.05, Math.min(0.97, f.h)));
    const n = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
    if (f.part.startsWith("leg") && f.zone === "inseam") n.set(side === "left" ? -1 : 1, 0, 0.2).normalize();
    return { pos: along.add(n.clone().multiplyScalar(r)), normal: n };
  }
  if (f.part === "collar") {
    return { pos: new THREE.Vector3(0, c.garmentTop - 1, 0.05 * c.H * SZ + 1), normal: new THREE.Vector3(0, 0.3, 1).normalize() };
  }
  if (f.part === "waistband") {
    const r = (c.g.waist ?? c.b.waist) / TAU + 1;
    return { pos: new THREE.Vector3(Math.sin(th) * r * SX, c.garmentTop - 2, Math.cos(th) * r * SZ), normal: out };
  }
  const y = c.garmentBottom + f.h * (c.garmentTop - c.garmentBottom);
  const chestR = (c.g.chest ?? c.b.chest + 10) / TAU;
  const r = Math.max(radiusAt(c.profile, y) + 0.9, Math.min(chestR, radiusAt(c.profile, y) + 8)) + 0.5;
  return { pos: new THREE.Vector3(Math.sin(th) * r * SX, y, Math.cos(th) * r * SZ), normal: out };
}

/** The average colour of the middle of photo 1, to paint the piece. Falls back to the brand ink. */
export async function sampleColour(src: string): Promise<string> {
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 24;
    c.height = 30;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "#3b4a5a";
    // the middle third of the photo is the chest of the piece on the model
    ctx.drawImage(img, img.naturalWidth * 0.3, img.naturalHeight * 0.3, img.naturalWidth * 0.4, img.naturalHeight * 0.3, 0, 0, 24, 30);
    const d = ctx.getImageData(0, 0, 24, 30).data;
    // the studio background is a pale grey; skip pixels close to it and skin tones, keep the cloth
    const keep: number[][] = [];
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const pale = min > 200 && max - min < 18;
      const skin = r > g + 15 && g > b + 5 && r > 120 && max - min < 90;
      if (!pale && !skin) keep.push([r, g, b]);
    }
    // the most coloured half of what is left: a plaid or print averages to grey otherwise
    const sat = (px: number[]) => Math.max(...px) - Math.min(...px);
    keep.sort((a, b) => sat(b) - sat(a));
    const use = keep.length > 40 ? keep.slice(0, Math.ceil(keep.length / 2)) : [[59, 74, 90]];
    const avg = [0, 1, 2].map((k) => Math.round(use.reduce((s, px) => s + px[k]!, 0) / use.length));
    return `rgb(${avg[0]}, ${avg[1]}, ${avg[2]})`;
  } catch {
    return "#3b4a5a";
  }
}
