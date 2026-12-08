import * as THREE from "three";
import maplibregl, { type CustomLayerInterface, type Map as MLMap } from "maplibre-gl";

/**
 * AmarMap's own low-poly 3D car, drawn with Three.js inside the MapLibre
 * scene so it tilts and turns with the map. Built from simple shapes in code
 * (no downloaded model). The car faces -Z (north) before rotation.
 */
/** Length of the car on screen, in CSS pixels. */
const CAR_SCREEN_PX = 64;
const CAR_LENGTH_M = 4.6;

function buildCar(): THREE.Group {
  const car = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({ color: 0x2f6bff, metalness: 0.45, roughness: 0.32 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.3, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0f1b33, metalness: 0.9, roughness: 0.08 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.9 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 1.6 });
  const head = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 1.4 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.2 });

  // Body: side profile extruded across the car's width (metres).
  const L = 4.6;
  const W = 1.86;
  const profile = new THREE.Shape();
  profile.moveTo(-L / 2, 0.32);
  profile.lineTo(-L / 2, 0.78);
  profile.quadraticCurveTo(-L / 2 + 0.05, 0.92, -L / 2 + 0.45, 0.95); // front bumper to bonnet
  profile.lineTo(-0.75, 1.0);
  profile.lineTo(L / 2 - 0.25, 0.98);
  profile.quadraticCurveTo(L / 2, 0.95, L / 2, 0.75);
  profile.lineTo(L / 2, 0.32);
  profile.lineTo(-L / 2, 0.32);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(profile, { depth: W, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3 }),
    paint,
  );
  body.geometry.translate(0, 0, -W / 2);
  // Profile was drawn along X; turn it so the front (−X) points to −Z.
  body.rotation.y = -Math.PI / 2;
  car.add(body);

  // Cabin (glasshouse)
  const cab = new THREE.Shape();
  cab.moveTo(-0.85, 0.98);
  cab.lineTo(-0.2, 1.42);
  cab.lineTo(1.05, 1.42);
  cab.lineTo(1.55, 0.98);
  cab.lineTo(-0.85, 0.98);
  const cabin = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cab, { depth: W - 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }),
    glass,
  );
  cabin.geometry.translate(0, 0, -(W - 0.24) / 2);
  cabin.rotation.y = -Math.PI / 2;
  car.add(cabin);

  // Roof panel
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.34, 0.05, 1.2), paint);
  roof.position.set(0, 1.45, 0.42);
  car.add(roof);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [
    [-W / 2, -1.45],
    [W / 2, -1.45],
    [-W / 2, 1.4],
    [W / 2, 1.4],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tyre);
    w.position.set(x, 0.34, z);
    car.add(w);
    const r = new THREE.Mesh(rimGeo, rim);
    r.position.set(x, 0.34, z);
    car.add(r);
  }

  // Lights and trim
  for (const x of [-0.62, 0.62]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.06), head);
    h.position.set(x, 0.8, -L / 2 - 0.08);
    car.add(h);
  }
  const tl = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.09, 0.06), tail);
  tl.position.set(0, 0.86, L / 2 + 0.08);
  car.add(tl);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.16, L - 1.2), trim);
  skirt.position.set(0, 0.32, 0);
  car.add(skirt);
  // AmarMap accent line along the sides
  for (const x of [-W / 2 - 0.09, W / 2 + 0.09]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, L - 1.1), accent);
    a.position.set(x, 0.62, 0);
    car.add(a);
  }

  // Soft contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 2.9, 1);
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
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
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
