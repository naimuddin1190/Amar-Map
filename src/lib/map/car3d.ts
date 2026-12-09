import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import maplibregl, { type CustomLayerInterface, type Map as MLMap } from "maplibre-gl";

import type { TravelMode } from "@/lib/types";

/**
 * AmarMap's own 3D vehicles (car, motorbike, CNG, bus, train, bicycle, walker),
 * drawn with Three.js inside the MapLibre scene so they tilt and turn with the
 * map. Built from shapes in code (no downloaded model). Each faces -Z (north)
 * before rotation, with Y up, +X to its right and sizes in metres.
 */
/** How big each one looks on screen (CSS px for its length) and its real length. */
const SIZE: Record<TravelMode, { px: number; m: number }> = {
  car: { px: 100, m: 4.6 },
  motorcycle: { px: 70, m: 2.1 },
  cng: { px: 80, m: 2.65 },
  bus: { px: 150, m: 10.5 },
  train: { px: 140, m: 16.5 }, // the engine; the coach trails behind
  bike: { px: 64, m: 1.8 },
  walk: { px: 60, m: 1.75 }, // a person is measured by height
};

type V3 = [number, number, number];

// ---------- shared pieces ----------

/** Car paint with a clear coat, so it shines like the real thing. */
function paint(color: number, metalness = 0) {
  return new THREE.MeshPhysicalMaterial({ color, metalness, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.2 });
}
function std(color: number, metalness = 0.1, roughness = 0.6) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}
function glow(color: number, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.3 });
}
const glassMat = () =>
  new THREE.MeshStandardMaterial({ color: 0x0d141c, metalness: 0.6, roughness: 0.1, envMapIntensity: 0.5 });

function box(w: number, h: number, d: number, mat: THREE.Material, at: V3, parent: THREE.Object3D) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(...at);
  parent.add(m);
  return m;
}

/**
 * A side profile (u along the length, front at -u; v up) extruded across the
 * width with rounded edges. `width` is the full outside width.
 */
function sideExtrude(shape: THREE.Shape, width: number, bevel: number, mat: THREE.Material) {
  const depth = Math.max(0.01, width - 2 * bevel);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 18,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2); // u → z (front to -Z), extrusion → x
  return new THREE.Mesh(geo, mat);
}

/** A box with rounded edges, centred on `at`: length along Z. */
function rbox(len: number, h: number, w: number, r: number, mat: THREE.Material, at: V3, parent: THREE.Object3D) {
  const s = new THREE.Shape();
  const u = len / 2 - r;
  const v = h / 2 - r;
  s.moveTo(-u, -v);
  s.lineTo(u, -v);
  s.lineTo(u, v);
  s.lineTo(-u, v);
  s.lineTo(-u, -v);
  const m = sideExtrude(s, w, r, mat);
  m.position.set(...at);
  parent.add(m);
  return m;
}

/**
 * The underside of a body, drawn from the back (u = from) to the front
 * (u = to), with a round wheel arch over each wheel.
 */
function archedBottom(s: THREE.Shape, from: number, to: number, y: number, arches: number[], r: number, cy: number) {
  const dy = y - cy;
  const dx = Math.sqrt(Math.max(0, r * r - dy * dy));
  const a0 = Math.atan2(dy, dx);
  s.lineTo(from, y);
  for (const cx of [...arches].sort((p, q) => q - p)) {
    s.lineTo(cx + dx, y);
    s.absarc(cx, cy, r, a0, Math.PI - a0, false);
  }
  s.lineTo(to, y);
}

/** Dark inner lining of a wheel arch, so it reads as a hole in the body. */
function archLiner(r: number, width: number, at: V3, parent: THREE.Object3D) {
  const geo = new THREE.CylinderGeometry(r, r, width, 24, 1, true, 0, Math.PI);
  geo.rotateZ(Math.PI / 2);
  geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, std(0x090b0f, 0, 0.95));
  m.position.set(...at);
  parent.add(m);
}

/** A road wheel: tyre, alloy rim with spokes, hub cap. Axle along X. */
function roadWheel(r: number, w: number, at: V3, parent: THREE.Object3D, spokes = 5, rimColor = 0xc9d1db) {
  const g = new THREE.Group();
  const tyre = new THREE.CylinderGeometry(r, r, w, 28);
  tyre.rotateZ(Math.PI / 2);
  g.add(new THREE.Mesh(tyre, std(0x111317, 0, 0.92)));
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.9, roughness: 0.28 });
  const side = Math.sign(at[0]) || 1;
  const face = side * (w / 2 + 0.004);
  const rim = new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.02, 24);
  rim.rotateZ(Math.PI / 2);
  const rimMesh = new THREE.Mesh(rim, std(0x2a2f36, 0.6, 0.4));
  rimMesh.position.x = face - side * 0.01;
  g.add(rimMesh);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.64, r * 0.05, 8, 28), rimMat);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = face;
  g.add(ring);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, r * 0.6, r * 0.13), rimMat);
    sp.position.set(face, Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32);
    sp.rotation.x = -a;
    g.add(sp);
  }
  const hub = new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.03, 16);
  hub.rotateZ(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hub, rimMat);
  hubMesh.position.x = face;
  g.add(hubMesh);
  g.position.set(...at);
  parent.add(g);
}

/** Soft radial texture for shadows and glows (made once). */
let softTex: THREE.Texture | null = null;
function soft(): THREE.Texture {
  if (softTex) return softTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.55, "rgba(255,255,255,0.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

/** A soft contact shadow under the vehicle and a faint blue "you are here" glow. */
function groundGlow(group: THREE.Group, w: number, l: number, z = 0) {
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);
  const halo = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, map: soft(), transparent: true, opacity: 0.35, depthWrite: false }),
  );
  halo.scale.set(w * 2.1, 1, l * 1.5);
  halo.position.set(0, 0.01, z);
  group.add(halo);
  const shadow = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({ color: 0x000000, map: soft(), transparent: true, opacity: 0.7, depthWrite: false }),
  );
  shadow.scale.set(w * 1.35, 1, l * 1.12);
  shadow.position.set(0, 0.02, z);
  group.add(shadow);
}

/** Headlight beams on the road ahead (front at z = front). */
function beams(group: THREE.Group, xs: number[], front: number, reach: number) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff4d6,
    map: soft(),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const x of xs) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.scale.set(reach * 0.45, 1, reach);
    m.position.set(x * 1.4, 0.03, front - reach * 0.42);
    group.add(m);
  }
}

// ---------- car: a modern sedan ----------

function buildCar(): THREE.Group {
  const car = new THREE.Group();
  const body = paint(0xfafbfc);
  const black = std(0x15181d, 0.3, 0.5);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe5e9ee, metalness: 1, roughness: 0.18 });
  const glass = glassMat();
  const L = 4.6;
  const W = 1.8;
  const B = 0.08;
  const e = L / 2 - B;
  const FRONT = -1.42;
  const REAR = 1.38;

  // Lower body: nose, bonnet, waist, boot, and arches over the wheels.
  const p = new THREE.Shape();
  p.moveTo(-e, 0.3);
  p.lineTo(-e, 0.6);
  p.quadraticCurveTo(-e, 0.78, -e + 0.24, 0.8);
  p.quadraticCurveTo(-1.6, 0.9, -0.95, 0.93);
  p.lineTo(1.5, 0.98);
  p.lineTo(2.0, 0.96);
  p.quadraticCurveTo(e, 0.94, e, 0.74);
  archedBottom(p, e, -e, 0.3, [FRONT, REAR], 0.44, 0.33);
  car.add(sideExtrude(p, W, B, body));

  // Glasshouse: windscreen, side glass, rear window.
  const g = new THREE.Shape();
  g.moveTo(-0.95, 0.9);
  g.lineTo(-0.15, 1.36);
  g.quadraticCurveTo(0.1, 1.42, 0.35, 1.42);
  g.lineTo(0.95, 1.41);
  g.quadraticCurveTo(1.15, 1.4, 1.3, 1.26);
  g.lineTo(1.62, 0.97);
  g.lineTo(-0.95, 0.9);
  car.add(sideExtrude(g, 1.58, 0.07, glass));

  // Roof panel in body colour, a little wider than the glass.
  const r = new THREE.Shape();
  r.moveTo(-0.1, 1.38);
  r.quadraticCurveTo(0.1, 1.45, 0.35, 1.46);
  r.lineTo(0.95, 1.45);
  r.quadraticCurveTo(1.12, 1.44, 1.22, 1.36);
  r.lineTo(-0.1, 1.38);
  car.add(sideExtrude(r, 1.6, 0.04, body));

  // Pillars: A (windscreen edges), B (black, between the doors), C (thick, at the back).
  for (const x of [-0.79, 0.79]) {
    car.add(rod([x, 0.93, -0.92], [x * 0.96, 1.4, -0.12], 0.035, body));
    box(0.04, 0.45, 0.12, black, [x * 1.01, 1.17, 0.42], car);
    car.add(rod([x, 1.4, 1.02], [x, 0.99, 1.58], 0.06, body));
    // Window line trim and door handles
    box(0.02, 0.02, 2.4, chrome, [x * 1.02, 0.95, 0.32], car);
    box(0.03, 0.03, 0.14, chrome, [x * 1.14, 0.8, -0.15], car);
    box(0.03, 0.03, 0.14, chrome, [x * 1.14, 0.8, 0.85], car);
    // Door shut lines
    box(0.006, 0.5, 0.012, black, [x * 1.14, 0.62, -0.42], car);
    box(0.006, 0.5, 0.012, black, [x * 1.14, 0.62, 0.48], car);
    box(0.006, 0.42, 0.012, black, [x * 1.14, 0.62, 1.32], car);
    // Wing mirrors
    box(0.1, 0.11, 0.18, body, [x * 1.24, 0.99, -0.72], car);
    box(0.01, 0.09, 0.14, glass, [x * 1.24, 0.99, -0.62], car);
  }

  // Front: grille, headlamps, number plate, lower intake.
  box(0.95, 0.17, 0.06, black, [0, 0.6, -L / 2 + 0.03], car);
  box(0.95, 0.02, 0.065, chrome, [0, 0.67, -L / 2 + 0.03], car);
  box(1.25, 0.1, 0.06, black, [0, 0.36, -L / 2 + 0.05], car);
  box(0.52, 0.12, 0.02, std(0xf8fafc), [0, 0.47, -L / 2 + 0.02], car);
  for (const x of [-0.62, 0.62]) {
    box(0.42, 0.11, 0.1, black, [x, 0.71, -L / 2 + 0.09], car);
    box(0.36, 0.06, 0.1, glow(0xf8fbff, 2.2), [x, 0.72, -L / 2 + 0.08], car);
    box(0.08, 0.04, 0.1, glow(0xffb020, 1.2), [x * 1.32, 0.66, -L / 2 + 0.12], car);
  }

  // Back: tail lamps that wrap the corners, a light bar, plate, bumper.
  for (const x of [-0.6, 0.6]) {
    box(0.5, 0.13, 0.08, glow(0xff1e3c, 1.8), [x, 0.8, L / 2 - 0.02], car);
    box(0.08, 0.12, 0.3, glow(0xff1e3c, 1.4), [x * 1.42, 0.8, L / 2 - 0.15], car);
  }
  box(0.7, 0.03, 0.06, glow(0xff1e3c, 1), [0, 0.82, L / 2 - 0.01], car);
  box(0.52, 0.12, 0.02, std(0xf8fafc), [0, 0.58, L / 2 + 0.02], car);
  box(1.4, 0.1, 0.06, black, [0, 0.38, L / 2], car);

  // Wheels in their arches
  for (const z of [FRONT, REAR]) {
    archLiner(0.37, W - 0.12, [0, 0.33, z], car);
    for (const x of [-0.77, 0.77]) roadWheel(0.33, 0.22, [x, 0.33, z], car);
  }

  beams(car, [-0.62, 0.62], -L / 2, 5);
  groundGlow(car, W, L);
  return car;
}

// ---------- CNG auto-rickshaw (green, caged, three wheels) ----------

function buildCng(): THREE.Group {
  const g = new THREE.Group();
  const green = paint(0x15803d);
  const cage = std(0x0f2a1a, 0.5, 0.45);
  const black = std(0x15181d, 0.2, 0.6);
  const seat = std(0x3b2a22, 0, 0.8);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe5e9ee, metalness: 1, roughness: 0.2 });

  // Floor tub along the whole length, arched over the back wheels.
  const tub = new THREE.Shape();
  tub.moveTo(-1.0, 0.32);
  tub.lineTo(-1.0, 0.72);
  tub.lineTo(1.24, 0.72);
  tub.quadraticCurveTo(1.3, 0.72, 1.3, 0.62);
  archedBottom(tub, 1.3, -1.0, 0.32, [0.82], 0.3, 0.24);
  g.add(sideExtrude(tub, 1.3, 0.06, green));

  // Front nose: a rounded shield over the single front wheel.
  const nose = new THREE.Shape();
  nose.moveTo(-1.26, 0.45);
  nose.lineTo(-1.26, 0.78);
  nose.quadraticCurveTo(-1.24, 1.06, -0.98, 1.08);
  nose.lineTo(-0.78, 1.08);
  nose.lineTo(-0.78, 0.45);
  nose.lineTo(-1.26, 0.45);
  g.add(sideExtrude(nose, 1.12, 0.07, green));
  // Mudguard over the front wheel
  const guard = new THREE.CylinderGeometry(0.27, 0.27, 0.22, 20, 1, true, 0, Math.PI);
  guard.rotateZ(Math.PI / 2);
  guard.rotateX(Math.PI / 2);
  const gm = new THREE.Mesh(guard, green);
  gm.position.set(0, 0.24, -1.0);
  g.add(gm);

  // Windscreen, then the roof canopy that curves down at the front and back.
  const ws = box(1.0, 0.56, 0.03, glassMat(), [0, 1.36, -0.88], g);
  ws.rotation.x = -0.2;
  const roof = new THREE.Shape();
  roof.moveTo(-0.9, 1.58);
  roof.quadraticCurveTo(-0.84, 1.76, -0.55, 1.76);
  roof.lineTo(0.85, 1.76);
  roof.quadraticCurveTo(1.32, 1.76, 1.32, 1.3);
  roof.lineTo(1.25, 1.3);
  roof.quadraticCurveTo(1.25, 1.69, 0.85, 1.69);
  roof.lineTo(-0.55, 1.69);
  roof.quadraticCurveTo(-0.78, 1.69, -0.83, 1.56);
  roof.lineTo(-0.9, 1.58);
  g.add(sideExtrude(roof, 1.36, 0.03, green));

  // Rounded back: solid lower panel under the curve of the roof, small rear window.
  const back = new THREE.Shape();
  back.moveTo(0.98, 0.72);
  back.lineTo(1.3, 0.72);
  back.lineTo(1.3, 1.32);
  back.quadraticCurveTo(1.25, 1.66, 0.98, 1.68);
  back.lineTo(0.98, 0.72);
  g.add(sideExtrude(back, 1.3, 0.04, green));
  box(0.8, 0.26, 0.02, glassMat(), [0, 1.36, 1.335], g);

  // The metal cage on both sides: posts and rails.
  for (const x of [-0.63, 0.63]) {
    for (let z = -0.7; z <= 0.95; z += 0.12) g.add(rod([x, 0.74, z], [x, 1.68, z], 0.011, cage));
    for (const y of [0.75, 1.2]) g.add(rod([x, y, -0.8], [x, y, 0.98], 0.02, green));
    g.add(rod([x, 0.74, -0.8], [x, 1.62, -0.86], 0.03, green));
    g.add(rod([x, 0.74, 0.2], [x, 1.7, 0.2], 0.03, green)); // door post
  }

  // Seats, driver and handlebar
  box(0.5, 0.1, 0.4, seat, [0, 0.86, -0.3], g);
  box(1.12, 0.12, 0.5, seat, [0, 0.88, 0.72], g);
  box(1.12, 0.55, 0.1, seat, [0, 1.18, 1.0], g);
  g.add(rod([-0.28, 1.08, -0.7], [0.28, 1.08, -0.7], 0.022, black));
  const m = materials();
  m.shirt.color.set(0x7c8b98);
  const driver = new THREE.Group();
  driver.scale.setScalar(0.85);
  rider(driver, m, [0, 1.0, -0.3], [0.3, 1.24, -0.82], [0.18, 0.55, -0.92], false);
  g.add(driver);

  // Lights, plate, white stripe
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), glow(0xf8fbff, 2.2));
  lamp.position.set(0, 0.86, -1.33);
  g.add(lamp);
  for (const x of [-0.45, 0.45]) {
    box(0.07, 0.05, 0.05, glow(0xffb020, 1.2), [x, 0.95, -1.17], g);
    box(0.12, 0.08, 0.03, glow(0xff1e3c, 1.8), [x, 0.6, 1.33], g);
  }
  box(0.4, 0.12, 0.02, std(0xf8fafc), [0, 0.55, 1.34], g);
  for (const x of [-0.655, 0.655]) box(0.01, 0.05, 2.2, std(0xf1f5f2), [x, 0.6, 0.15], g);
  box(0.06, 0.04, 0.3, chrome, [0.5, 0.3, 1.2], g); // exhaust

  // Wheels: one in front, two behind
  roadWheel(0.22, 0.14, [0, 0.22, -1.0], g, 4);
  archLiner(0.25, 1.2, [0, 0.24, 0.82], g);
  for (const x of [-0.58, 0.58]) roadWheel(0.22, 0.15, [x, 0.22, 0.82], g, 4);

  beams(g, [0], -1.33, 3.5);
  groundGlow(g, 1.3, 2.65);
  return g;
}

// ---------- bus: red-and-white city bus ----------

function buildBus(): THREE.Group {
  const g = new THREE.Group();
  const red = paint(0xc81e1e);
  const white = paint(0xf4f5f2);
  const black = std(0x15181d, 0.2, 0.6);
  const glass = glassMat();
  const L = 10.5;
  const W = 2.5;
  const B = 0.14;
  const e = L / 2 - B;
  const FRONT = -3.2;
  const REAR = 2.6;

  const p = new THREE.Shape();
  p.moveTo(-e, 0.4);
  p.lineTo(-e, 2.9);
  p.quadraticCurveTo(-e, 3.02, -e + 0.15, 3.02);
  p.lineTo(e - 0.1, 3.02);
  p.quadraticCurveTo(e, 3.02, e, 2.9);
  archedBottom(p, e, -e, 0.4, [FRONT, REAR], 0.62, 0.5);
  g.add(sideExtrude(p, W, B, red));

  // White top half: the window band sits in it.
  rbox(L + 0.02, 1.25, W + 0.02, 0.1, white, [0, 2.45, 0], g);
  // Side windows with pillars between them
  for (const x of [-W / 2 - 0.012, W / 2 + 0.012]) {
    box(0.01, 0.9, L - 1.4, glass, [x, 2.2, 0.35], g);
    for (let z = -4.2; z <= 5.0; z += 1.15) box(0.012, 0.92, 0.12, white, [x * 1.002, 2.2, z], g);
    box(0.012, 0.1, L - 0.3, red, [x, 1.62, 0], g); // red stripe under the windows
  }
  // Doors on the left (kerb) side: front and middle
  for (const z of [-4.35, 0.75]) {
    box(0.02, 2.05, 0.95, glass, [-W / 2 - 0.015, 1.5, z], g);
    box(0.025, 2.05, 0.03, black, [-W / 2 - 0.02, 1.5, z], g);
  }

  // Front: big windscreen, destination sign, lamps, bumper
  const ws = box(2.3, 1.35, 0.04, glass, [0, 2.15, -L / 2 - 0.01], g);
  ws.rotation.x = 0.04;
  box(1.7, 0.26, 0.04, glow(0xff9a1f, 1.6), [0, 2.95, -L / 2 - 0.02], g);
  box(2.4, 0.3, 0.1, black, [0, 0.55, -L / 2 - 0.02], g);
  box(0.52, 0.12, 0.02, std(0xf8fafc), [0, 0.8, -L / 2 - 0.03], g);
  for (const x of [-0.92, 0.92]) {
    box(0.42, 0.16, 0.05, black, [x, 0.95, -L / 2 - 0.02], g);
    box(0.34, 0.1, 0.05, glow(0xf8fbff, 2.2), [x, 0.95, -L / 2 - 0.03], g);
    // Mirrors on arms
    g.add(rod([x * 1.3, 2.6, -L / 2 + 0.1], [x * 1.45, 2.5, -L / 2 - 0.35], 0.025, black));
    box(0.1, 0.38, 0.14, black, [x * 1.47, 2.3, -L / 2 - 0.38], g);
  }

  // Back: window, tail lamps, bumper, plate
  box(1.9, 0.8, 0.02, glass, [0, 2.35, L / 2 + 0.01], g);
  for (const x of [-1.05, 1.05]) box(0.18, 0.55, 0.05, glow(0xff1e3c, 1.8), [x, 1.0, L / 2 + 0.01], g);
  box(2.4, 0.25, 0.1, black, [0, 0.5, L / 2 + 0.02], g);
  box(0.52, 0.12, 0.02, std(0xf8fafc), [0, 0.85, L / 2 + 0.03], g);

  // Roof air-conditioning unit
  rbox(2.0, 0.2, 1.4, 0.08, std(0xaeb6bf, 0.3, 0.5), [0, 3.16, -0.8], g);

  for (const z of [FRONT, REAR]) {
    archLiner(0.55, W - 0.16, [0, 0.5, z], g);
    for (const x of [-1.0, 1.0]) roadWheel(0.5, 0.32, [x, 0.5, z], g, 8, 0xa7b0bb);
  }

  beams(g, [-0.92, 0.92], -L / 2, 9);
  groundGlow(g, W, L);
  return g;
}

// ---------- train: Bangladesh Railway engine with one coach ----------

function bogie(g: THREE.Group, z: number, axles: number) {
  const steel = std(0x2b2f36, 0.7, 0.4);
  box(2.2, 0.45, axles * 1.05 + 0.4, std(0x1a1d22, 0.4, 0.6), [0, 0.68, z], g);
  for (let i = 0; i < axles; i++) {
    const az = z + (i - (axles - 1) / 2) * 1.05;
    for (const x of [-0.78, 0.78]) {
      const wg = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 20);
      wg.rotateZ(Math.PI / 2);
      const w = new THREE.Mesh(wg, steel);
      w.position.set(x, 0.46, az);
      g.add(w);
    }
  }
}

function buildTrain(): THREE.Group {
  const g = new THREE.Group();
  const green = paint(0x0b6b3a);
  const red = paint(0xd21f2b);
  const yellow = paint(0xf5c518);
  const white = paint(0xf2f4f1);
  const dark = std(0x1a1d22, 0.4, 0.6);
  const glass = glassMat();

  // --- Engine (centre at z = 0, front at z = -8.25)
  box(2.8, 0.35, 16, dark, [0, 1.1, 0], g); // underframe
  bogie(g, -5.2, 3);
  bogie(g, 5.2, 3);
  rbox(13.4, 2.5, 2.6, 0.12, green, [0, 2.52, 1.4], g); // long hood
  rbox(2.6, 2.85, 2.9, 0.14, green, [0, 2.68, -6.85], g); // cab
  for (const x of [-1.46, 1.46]) {
    box(0.02, 0.22, 16.2, red, [x * 0.99, 1.62, -0.05], g); // red side stripe
    box(0.02, 0.6, 0.9, glass, [x, 3.15, -6.85], g); // cab side windows
  }
  // Front face: yellow warning band, two windscreens, headlamps
  box(2.92, 0.62, 0.05, yellow, [0, 1.62, -8.17], g);
  for (const x of [-0.62, 0.62]) {
    box(1.05, 0.72, 0.05, glass, [x, 3.2, -8.18], g);
    box(0.22, 0.16, 0.05, glow(0xf8fbff, 2.2), [x * 1.4, 2.15, -8.19], g);
  }
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), glow(0xf8fbff, 2.4));
  top.position.set(0, 3.95, -8.17);
  g.add(top);
  // Roof fans on the hood
  for (const z of [-2.5, 0.5, 3.5, 6.5]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 22), dark);
    f.position.set(0, 3.8, z);
    g.add(f);
  }
  box(0.4, 0.25, 0.4, glow(0xff1e3c, 1.4), [0.9, 1.9, 8.05], g);

  // --- One coach behind it (white with the flag's green and red stripes)
  const cz = 8 + 0.9 + 9.5;
  box(2.8, 0.35, 18.6, dark, [0, 1.1, cz], g);
  bogie(g, cz - 6.6, 2);
  bogie(g, cz + 6.6, 2);
  rbox(19, 2.7, 2.9, 0.14, white, [0, 2.6, cz], g);
  rbox(18.8, 0.24, 2.8, 0.1, std(0xc9ced4, 0.3, 0.5), [0, 3.98, cz], g); // roof
  for (const x of [-1.46, 1.46]) {
    box(0.02, 0.75, 16.8, glass, [x * 1.01, 2.75, cz], g);
    for (let z = cz - 8.2; z <= cz + 8.3; z += 1.3) box(0.025, 0.77, 0.16, white, [x * 1.012, 2.75, z], g);
    box(0.02, 0.2, 18.6, green, [x * 1.01, 2.2, cz], g);
    box(0.02, 0.08, 18.6, red, [x * 1.01, 1.98, cz], g);
    for (const dz of [-8.9, 8.9]) box(0.025, 1.9, 0.8, std(0x334155, 0.3, 0.5), [x * 1.012, 2.2, cz + dz], g);
  }
  box(1.0, 2.4, 0.9, dark, [0, 2.4, 8.45], g); // gangway between the two

  // --- Track under it: rails on concrete sleepers over ballast
  const len = 52;
  const mid = 9;
  const ballast = new THREE.PlaneGeometry(3.6, len);
  ballast.rotateX(-Math.PI / 2);
  const bm = new THREE.Mesh(ballast, std(0x4a4540, 0, 1));
  bm.position.set(0, 0.015, mid);
  g.add(bm);
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.1, 0.24), std(0x9a968f, 0, 0.9), 80);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < 80; i++) {
    tmp.position.set(0, 0.06, mid - len / 2 + i * (len / 80));
    tmp.updateMatrix();
    sleepers.setMatrixAt(i, tmp.matrix);
  }
  g.add(sleepers);
  for (const x of [-0.84, 0.84]) box(0.08, 0.14, len, std(0xb8bec6, 0.9, 0.3), [x, 0.16, mid], g);

  beams(g, [-0.8, 0.8], -8.2, 22);
  groundGlow(g, 3.2, 16.5);
  return g;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** A round rod from a to b (frames, limbs, forks). */
function rod(a: [number, number, number], b: [number, number, number], r: number, mat: THREE.Material) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(Y_AXIS, vb.clone().sub(va).normalize());
  return m;
}

function materials() {
  return {
    paint: new THREE.MeshStandardMaterial({ color: 0x1d5bff, metalness: 0.3, roughness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.3, roughness: 0.55 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.9 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.25 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc68a5e, roughness: 0.7 }),
    shirt: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 }),
    trousers: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 }),
    helmet: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.25 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 1.8 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 2 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.6 }),
  };
}

/** A wheel standing upright, rolling along Z. */
function wheel(z: number, r: number, tube: number, m: ReturnType<typeof materials>) {
  const g = new THREE.Group();
  const tyreMesh = new THREE.Mesh(new THREE.TorusGeometry(r - tube, tube, 10, 28), m.tyre);
  tyreMesh.rotation.y = Math.PI / 2;
  g.add(tyreMesh);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, tube * 1.6, 18), m.chrome);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  g.position.set(0, r, z);
  return g;
}

/** A seated rider: hips at `hip`, hands reaching `hands` (z), leaning forward. */
function rider(
  group: THREE.Group,
  m: ReturnType<typeof materials>,
  hip: [number, number, number],
  hands: [number, number, number],
  feet: [number, number, number],
  helmet: boolean,
) {
  const shoulder: [number, number, number] = [0, hip[1] + 0.5, hip[2] - 0.2];
  group.add(rod(hip, shoulder, 0.16, m.shirt));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), helmet ? m.helmet : m.skin);
  head.position.set(0, shoulder[1] + 0.2, shoulder[2] - 0.06);
  if (helmet) head.scale.set(1.15, 1.1, 1.2);
  group.add(head);
  if (helmet) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.04), m.dark);
    visor.position.set(0, head.position.y, head.position.z - 0.15);
    group.add(visor);
  }
  for (const x of [-0.17, 0.17]) {
    group.add(rod([x, shoulder[1] - 0.04, shoulder[2]], [x * 1.6, hands[1], hands[2]], 0.05, m.shirt));
    group.add(rod([x * 0.6, hip[1], hip[2]], [x * 0.75, hip[1] - 0.08, hip[2] - 0.32], 0.07, m.trousers));
    group.add(rod([x * 0.75, hip[1] - 0.08, hip[2] - 0.32], [x * 0.9, feet[1], feet[2]], 0.06, m.trousers));
  }
}

function buildMotorbike(): THREE.Group {
  const g = new THREE.Group();
  const m = materials();
  const R = 0.31;
  g.add(wheel(-0.72, R, 0.08, m), wheel(0.72, R, 0.09, m));
  // Body: tank, engine block, tail
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.5), m.dark);
  engine.position.set(0, 0.42, 0.02);
  g.add(engine);
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), m.paint);
  tank.scale.set(0.95, 0.7, 1.5);
  tank.position.set(0, 0.78, -0.18);
  g.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.6), m.dark);
  seat.position.set(0, 0.8, 0.3);
  g.add(seat);
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.42), m.paint);
  tailPanel.position.set(0, 0.7, 0.62);
  tailPanel.rotation.x = -0.25;
  g.add(tailPanel);
  // Front fork, handlebar, lights
  g.add(rod([0, R, -0.72], [0, 0.98, -0.5], 0.035, m.chrome));
  g.add(rod([-0.36, 1.0, -0.47], [0.36, 1.0, -0.47], 0.025, m.dark));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), m.head);
  lamp.position.set(0, 0.88, -0.62);
  g.add(lamp);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.03), m.tail);
  tl.position.set(0, 0.78, 0.84);
  g.add(tl);
  // Exhaust
  g.add(rod([0.18, 0.34, 0.1], [0.2, 0.46, 0.78], 0.04, m.chrome));
  rider(g, m, [0, 0.9, 0.3], [0.3, 1.0, -0.47], [0.2, 0.42, -0.02], true);
  groundGlow(g, 0.9, 2.3);
  return g;
}

function buildBicycle(): THREE.Group {
  const g = new THREE.Group();
  const m = materials();
  const R = 0.34;
  g.add(wheel(-0.54, R, 0.035, m), wheel(0.54, R, 0.035, m));
  const rear: [number, number, number] = [0, R, 0.54];
  const front: [number, number, number] = [0, R, -0.54];
  const bb: [number, number, number] = [0, 0.3, 0.02];
  const seatTop: [number, number, number] = [0, 0.86, 0.18];
  const headTop: [number, number, number] = [0, 0.9, -0.4];
  const headLow: [number, number, number] = [0, 0.72, -0.44];
  for (const [a, b] of [
    [rear, bb],
    [rear, seatTop],
    [bb, seatTop],
    [bb, headLow],
    [seatTop, headTop],
    [headLow, front],
    [headTop, headLow],
  ] as const) {
    g.add(rod(a, b, 0.028, m.paint));
  }
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.26), m.dark);
  saddle.position.set(0, 0.92, 0.2);
  g.add(saddle);
  g.add(rod([-0.28, 0.96, -0.42], [0.28, 0.96, -0.42], 0.02, m.dark));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), m.head);
  lamp.position.set(0, 0.86, -0.5);
  g.add(lamp);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.03), m.tail);
  tl.position.set(0, 0.7, 0.42);
  g.add(tl);
  rider(g, m, [0, 1.0, 0.2], [0.26, 0.96, -0.42], [0.18, 0.32, -0.08], true);
  groundGlow(g, 0.8, 2);
  return g;
}

function buildWalker(): THREE.Group {
  const g = new THREE.Group();
  const m = materials();
  // Mid-stride so it reads as walking from above.
  for (const [x, step] of [
    [-0.11, -0.16],
    [0.11, 0.16],
  ]) {
    g.add(rod([x, 0.92, 0], [x, 0.48, step * 0.6], 0.075, m.trousers));
    g.add(rod([x, 0.48, step * 0.6], [x, 0.06, step], 0.065, m.trousers));
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), m.dark);
    shoe.position.set(x, 0.04, step - 0.05);
    g.add(shoe);
  }
  g.add(rod([0, 0.95, 0], [0, 1.42, -0.02], 0.17, m.shirt));
  for (const [x, swing] of [
    [-0.25, 0.16],
    [0.25, -0.16],
  ]) {
    g.add(rod([x, 1.42, -0.02], [x * 1.08, 0.98, swing], 0.05, m.shirt));
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), m.skin);
  head.position.set(0, 1.68, -0.03);
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.dark);
  hair.position.copy(head.position);
  hair.position.y += 0.01;
  g.add(hair);
  // A small direction arrow on the ground in front, so heading is clear.
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, -0.22);
  arrowShape.lineTo(0.16, 0.08);
  arrowShape.lineTo(0, 0.0);
  arrowShape.lineTo(-0.16, 0.08);
  arrowShape.lineTo(0, -0.22);
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), m.accent);
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(0, 0.03, -0.62);
  g.add(arrow);
  groundGlow(g, 0.9, 1.1);
  return g;
}

function buildVehicle(kind: TravelMode): THREE.Group {
  const build: Record<TravelMode, () => THREE.Group> = {
    car: buildCar,
    motorcycle: buildMotorbike,
    cng: buildCng,
    bus: buildBus,
    train: buildTrain,
    bike: buildBicycle,
    walk: buildWalker,
  };
  const g = build[kind]();
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) (mesh.material as THREE.Material).side = THREE.DoubleSide;
  });
  return g;
}


export interface CarLayer extends CustomLayerInterface {
  setPose(lng: number, lat: number, heading: number): void;
  setKind(kind: TravelMode): void;
}

/** Creates the custom layer. Position/heading glide smoothly between updates. */
export function createCarLayer(
  id = "am-car",
  onFrame?: (lng: number, lat: number) => void,
  initialKind: TravelMode = "car",
): CarLayer {
  let map: MLMap;
  let renderer: THREE.WebGLRenderer;
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  let kind = initialKind;
  let vehicle = buildVehicle(kind);
  scene.add(vehicle);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(-30, 80, 40);
  scene.add(sun);
  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.9);
  rimLight.position.set(40, 30, -60);
  scene.add(rimLight);

  // Glide state
  let from = { lng: 0, lat: 0, heading: 0 };
  let to = { lng: 0, lat: 0, heading: 0 };
  let startedAt = 0;
  let duration = 600;
  let hasPose = false;

  const lerpAngle = (a: number, b: number, t: number) => {
    const d = ((((b - a) % 360) + 540) % 360) - 180;
    return a + d * t;
  };

  const current = () => {
    const t = Math.min(1, (performance.now() - startedAt) / duration);
    const e = t * (2 - t); // ease-out
    return {
      lng: from.lng + (to.lng - from.lng) * e,
      lat: from.lat + (to.lat - from.lat) * e,
      heading: lerpAngle(from.heading, to.heading, e),
      done: t >= 1,
    };
  };

  return {
    id,
    type: "custom",
    renderingMode: "3d",

    setKind(next) {
      if (next === kind) return;
      kind = next;
      scene.remove(vehicle);
      vehicle = buildVehicle(kind);
      scene.add(vehicle);
      map?.triggerRepaint();
    },

    setPose(lng, lat, heading) {
      const now = performance.now();
      if (!hasPose) {
        from = to = { lng, lat, heading };
        hasPose = true;
      } else {
        const c = current();
        from = { lng: c.lng, lat: c.lat, heading: c.heading };
        to = { lng, lat, heading };
        // Glide over roughly the time between updates.
        duration = Math.min(1200, Math.max(200, now - startedAt));
      }
      startedAt = now;
      map?.triggerRepaint();
    },

    onAdd(m, gl) {
      map = m;
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      // A soft studio reflection so the clear-coat paint actually shines.
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environmentIntensity = 0.12;
        pmrem.dispose();
        renderer.resetState();
      } catch {
        // fine without reflections
      }
    },

    onRemove() {
      renderer?.dispose();
    },

    render(_gl, options) {
      if (!hasPose) return;
      const c = current();
      onFrame?.(c.lng, c.lat);
      const elevation = map.terrain ? (map.queryTerrainElevation([c.lng, c.lat]) ?? 0) : 0;
      const mc = maplibregl.MercatorCoordinate.fromLngLat([c.lng, c.lat], elevation);
      // Same size on screen at every zoom (like a nav puck), never smaller than the real car.
      const metresPerPx = (40075016.686 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
      const size = SIZE[kind];
      const boost = Math.max(1, (size.px * metresPerPx) / size.m);
      const s = mc.meterInMercatorCoordinateUnits() * boost;

      const model = new THREE.Matrix4()
        .makeTranslation(mc.x, mc.y, mc.z)
        .scale(new THREE.Vector3(s, -s, s))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
        .multiply(new THREE.Matrix4().makeRotationY((-c.heading * Math.PI) / 180));

      camera.projectionMatrix = new THREE.Matrix4()
        // Mercator (0..1) world → clip space, as in MapLibre's Three.js example.
        .fromArray(options.defaultProjectionData.mainMatrix as unknown as number[])
        .multiply(model);
      renderer.resetState();
      renderer.render(scene, camera);
      if (!c.done) map.triggerRepaint();
    },
  };
}
