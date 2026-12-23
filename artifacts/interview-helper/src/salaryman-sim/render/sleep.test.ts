import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { aim, asleep, measure } from "./sleep";

const thing = (x: number, z: number) => {
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))); g.position.set(x, 0, z); measure(g); return g;
};
const camera = () => { const c = new THREE.PerspectiveCamera(34, 1.6, 0.1, 200); c.position.set(0, 12, 12); c.lookAt(0, 0, 0); return c; };

describe("things out of the picture sleep", () => {
  it("keeps what is in the picture awake and rests what is far away", () => {
    aim(camera());
    const near = thing(0, 0), far = thing(90, 0);
    expect(asleep(near)).toBe(false); expect(near.visible).toBe(true);
    expect(asleep(far)).toBe(true); expect(far.visible).toBe(false);
  });
  it("wakes it, in its new place, when the camera arrives", () => {
    const c = camera(), g = thing(90, 0);
    aim(c); asleep(g);
    g.position.x = 91; g.updateMatrixWorld(true);
    expect(g.children[0].matrixWorld.elements[12]).toBe(90);
    c.position.set(90, 12, 12); c.lookAt(90, 0, 0); aim(c);
    expect(asleep(g)).toBe(false);
    g.updateMatrixWorld(true);
    expect(g.children[0].matrixWorld.elements[12]).toBe(91);
  });
  it("never rests anything that carries a light", () => {
    const g = new THREE.Group(); g.add(new THREE.PointLight()); g.position.set(90, 0, 0); measure(g);
    aim(camera()); expect(asleep(g)).toBe(false);
  });
  it("leaves something still in the shadow margin awake", () => {
    aim(camera()); expect(asleep(thing(0, 14))).toBe(false);
  });
});
