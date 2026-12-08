import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import maplibregl, { type CustomLayerInterface, type Map as MLMap } from "maplibre-gl";

import type { TravelMode } from "@/lib/types";

/**
 * AmarMap's own low-poly 3D vehicles (car, motorbike, bicycle, walker), drawn
 * with Three.js inside the MapLibre scene so they tilt and turn with the map.
 * Built from simple shapes in code (no downloaded model). Each faces -Z (north)
 * before rotation, with Y up and sizes in metres.
 */
/** How big each one looks on screen (CSS px for its length) and its real length. */
const SIZE: Record<TravelMode, { px: number; m: number }> = {
  car: { px: 100, m: 4.5 },
  motorcycle: { px: 70, m: 2.1 },
  bike: { px: 64, m: 1.8 },
  walk: { px: 60, m: 1.75 }, // a person is measured by height
};
const CAR_LENGTH_M = SIZE.car.m;

function buildCar(): THREE.Group {
  const car = new THREE.Group();

  // Glossy pearl-white body with a dark glasshouse, like the cars in car-nav apps.
  const paint = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, metalness: 0.25, roughness: 0.22 });
  const pearl = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.2 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.3, roughness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a1226, metalness: 0.4, roughness: 0.12 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.9 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.25 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 2 });
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 1.8 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.6 });

  const L = CAR_LENGTH_M;
  const W = 1.9;
  const B = 0.2; // bevel: rounds the body's sides so it isn't a box from behind

  // Body: low, sleek side profile (x = length, y = up), extruded across the width.
  const profile = new THREE.Shape();
  profile.moveTo(-L / 2 + B, 0.34);
  profile.lineTo(-L / 2 + B, 0.6);
  profile.quadraticCurveTo(-L / 2 + B, 0.76, -L / 2 + 0.6, 0.8); // nose up to bonnet
  profile.lineTo(-0.55, 0.9);
  profile.lineTo(L / 2 - 0.5, 0.92);
  profile.quadraticCurveTo(L / 2 - B, 0.9, L / 2 - B, 0.66); // boot down to the tail
  profile.lineTo(L / 2 - B, 0.34);
  profile.lineTo(-L / 2 + B, 0.34);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(profile, {
      depth: W - 2 * B,
      bevelEnabled: true,
      bevelSize: B,
      bevelThickness: B,
      bevelSegments: 6,
      curveSegments: 16,
    }),
    paint,
  );
  body.geometry.translate(0, 0, -(W - 2 * B) / 2);
  body.rotation.y = -Math.PI / 2; // profile was drawn along X; front (−X) now points to −Z
  car.add(body);

  // Cabin: a teardrop glasshouse set back on the body, narrower than it.
  const cab = new THREE.Shape();
  cab.moveTo(-0.7, 0.9);
  cab.quadraticCurveTo(-0.25, 1.32, 0.25, 1.36);
  cab.lineTo(0.95, 1.36);
  cab.quadraticCurveTo(1.45, 1.3, 1.75, 0.92);
  cab.lineTo(-0.7, 0.9);
  const cabW = W - 0.72;
  const cabin = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cab, {
      depth: cabW - 0.24,
      bevelEnabled: true,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 5,
      curveSegments: 12,
    }),
    glass,
  );
  cabin.geometry.translate(0, 0, -(cabW - 0.24) / 2);
  cabin.rotation.y = -Math.PI / 2;
  car.add(cabin);

  // Pearl-white roof panel on the glasshouse (two-tone look)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.3, 0.05, 0.8), pearl);
  roof.position.set(0, 1.47, 0.62);
  car.add(roof);

  // Wheels, tucked under the body
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 24);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 16);
  rimGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [
    [-W / 2 + 0.1, -1.42],
    [W / 2 - 0.1, -1.42],
    [-W / 2 + 0.1, 1.38],
    [W / 2 - 0.1, 1.38],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tyre);
    w.position.set(x, 0.33, z);
    car.add(w);
    const r = new THREE.Mesh(rimGeo, rim);
    r.position.set(x, 0.33, z);
    car.add(r);
  }

  // Lights: slim headlight bar at the front, full-width LED tail bar at the back.
  for (const x of [-0.58, 0.58]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.05), head);
    h.position.set(x, 0.66, -L / 2 - 0.02);
    car.add(h);
  }
  const tl = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.08, 0.05), tail);
  tl.position.set(0, 0.72, L / 2 + 0.02);
  car.add(tl);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.16, 0.05), trim);
  diffuser.position.set(0, 0.42, L / 2 + 0.02);
  car.add(diffuser);
  // Glowing accent line along each side
  for (const x of [-W / 2 - 0.005, W / 2 + 0.005]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, L - 1.3), accent);
    a.position.set(x, 0.56, 0.05);
    car.add(a);
  }

  // Ground: soft dark contact shadow plus a cyan under-glow
  const disc = new THREE.CircleGeometry(1, 40);
  const glow = new THREE.Mesh(
    disc,
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.scale.set(1.7, 3.2, 1);
  glow.position.y = 0.01;
  car.add(glow);
  const shadow = new THREE.Mesh(
    disc,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.15, 2.5, 1);
  shadow.position.y = 0.02;
  car.add(shadow);

  car.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) (mesh.material as THREE.Material).side = THREE.DoubleSide;
  });
  return car;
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

function groundGlow(group: THREE.Group, w: number, l: number) {
  const disc = new THREE.CircleGeometry(1, 40);
  const glow = new THREE.Mesh(
    disc,
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.scale.set(w * 0.9, l * 0.72, 1);
  glow.position.y = 0.01;
  group.add(glow);
  const shadow = new THREE.Mesh(
    disc,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(w * 0.6, l * 0.55, 1);
  shadow.position.y = 0.02;
  group.add(shadow);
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
  const g = kind === "motorcycle" ? buildMotorbike() : kind === "bike" ? buildBicycle() : kind === "walk" ? buildWalker() : buildCar();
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
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-30, 80, 40);
  scene.add(sun);
  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.2);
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
        scene.environmentIntensity = 0.25;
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
