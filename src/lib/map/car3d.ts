import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import maplibregl, { type CustomLayerInterface, type Map as MLMap } from "maplibre-gl";

/**
 * AmarMap's own low-poly 3D car, drawn with Three.js inside the MapLibre
 * scene so it tilts and turns with the map. Built from simple shapes in code
 * (no downloaded model). The car faces -Z (north) before rotation.
 */
/** Length of the car on screen, in CSS pixels. */
const CAR_SCREEN_PX = 118;
const CAR_LENGTH_M = 4.5;

function buildCar(): THREE.Group {
  const car = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({ color: 0x1d5bff, metalness: 0.3, roughness: 0.3 });
  const pearl = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.2, roughness: 0.3 });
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

export interface CarLayer extends CustomLayerInterface {
  setPose(lng: number, lat: number, heading: number): void;
}

/** Creates the custom layer. Position/heading glide smoothly between updates. */
export function createCarLayer(id = "am-car", onFrame?: (lng: number, lat: number) => void): CarLayer {
  let map: MLMap;
  let renderer: THREE.WebGLRenderer;
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const car = buildCar();
  scene.add(car);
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
      const boost = Math.max(1, (CAR_SCREEN_PX * metresPerPx) / CAR_LENGTH_M);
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
