import * as THREE from "three";

/** How far outside the picture a thing still counts as in it: its shadow and its glow reach further than it does. */
export const SLEEP_MARGIN = 7;

const box = new THREE.Box3(), size = new THREE.Vector3(), sphere = new THREE.Sphere(), frustum = new THREE.Frustum(), view = new THREE.Matrix4();
/** a sleeping thing keeps the place it had: nothing under it is worked out again until the camera comes back */
const still = () => {};

/** Measure a thing once, when it is put down: a ball around where it stands that holds all of its parts, with room for a door to slide. */
export function measure(m: THREE.Object3D): void {
  m.updateMatrixWorld(true);
  box.setFromObject(m);
  let r = 4;
  if (!box.isEmpty()) for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) r = Math.max(r, size.set(x, y, z).distanceTo(m.position) + 2.5);
  m.userData.reach = Number.isFinite(r) ? r : Infinity;
  // a light that sleeps would change how every surface is lit, so whatever carries one stays awake
  m.traverse((o) => { if ((o as THREE.Light).isLight) m.userData.reach = Infinity; });
}

/** Aim at what the camera sees now. Call once a frame, before any `asleep`. */
export function aim(camera: THREE.PerspectiveCamera): void {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
}

/** Put a thing to sleep when it is well out of the picture, wake it when it is not. Returns true while it sleeps. */
export function asleep(m: THREE.Object3D): boolean {
  const reach = (m.userData.reach as number | undefined) ?? Infinity;
  const off = reach !== Infinity && !frustum.intersectsSphere(sphere.set(m.position, reach + SLEEP_MARGIN));
  if (off !== !!m.userData.asleep) {
    m.userData.asleep = off;
    if (off) m.updateMatrixWorld = still; else delete (m as { updateMatrixWorld?: unknown }).updateMatrixWorld; // back to three's own
    m.visible = !off;
  }
  return off;
}
