import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const USE_MODEL = false;
import { CELL, asciiShader, buildPerson, glyphAtlas, type Look, type Rig } from "./LobbyScene3D";

export type GlbSlots = { suit?: number; shirt?: number; tie?: number; shoe?: number; hair?: number; glasses?: boolean; noTie?: boolean };
type Props = { look: Look; walking: boolean; className?: string; modelUrl?: string; slots?: GlbSlots; /** head and shoulders, standing, sweeping side to side */ bust?: boolean; /** how they carry themselves while standing */ stance?: "upright" | "slouch" | "easy" | "still" };
const GLB_SLOT: Record<string, keyof GlbSlots> = {
  "Charcoal navy 1980s suit": "suit", "Warm ivory shirt": "shirt", "Muted burgundy tie": "tie",
  "Polished black leather shoes": "shoe", "Procedural salt-and-pepper hair": "hair",
};

/** Live 3D person through the same ASCII shader as the world: slow turntable, drag to turn, idle or walk animation. */
export function PersonPreview3D({ look, walking, className, modelUrl, slots, bust, stance = "easy" }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ look, walking, slots, bust, stance });
  stateRef.current = { look, walking, slots, bust, stance };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.9;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
    camera.position.set(0, 1.3, 4.9);
    camera.lookAt(0, 1.05, 0);
    const target = new THREE.WebGLRenderTarget(2, 2);
    target.depthTexture = new THREE.DepthTexture(2, 2);
    const post = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const shader = new THREE.ShaderMaterial({ ...asciiShader, uniforms: THREE.UniformsUtils.clone(asciiShader.uniforms) });
    shader.uniforms.tGlyph.value = glyphAtlas();
    shader.uniforms.tScene.value = target.texture;
    shader.uniforms.tDepth.value = target.depthTexture;
    shader.uniforms.bgBlank.value = 1;
    post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader));

    scene.add(new THREE.AmbientLight(0xc0c6d8, 7));
    const key = new THREE.DirectionalLight(0xffe6c4, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 3; key.shadow.camera.bottom = -1;
    // a floor to stand on, so the body casts a shadow under the light
    const ground = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    key.position.set(-2.5, 3.5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x16e6ff, 5);
    rim.position.set(3, 2.5, -3.5);
    scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xff2fd0, 1.6);
    rim2.position.set(-3, 1.5, -3);
    scene.add(rim2);

    // real rigged model (the repo's salaryman avatar) with its own idle and walk animations
    let glb: THREE.Group | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    const actions: Record<string, THREE.AnimationAction> = {};
    let curAct = "";
    let lastSlots = "";
    let failed = false;
    // the imported model reads as a hunched monster through the ASCII pass: show the slender hand-built body instead
    if (modelUrl && USE_MODEL) {
      new GLTFLoader().load(modelUrl, (g) => {
        const root = g.scene;
        root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = (m.material as THREE.Material).clone(); });
        const box = new THREE.Box3().setFromObject(root);
        const sc = 1.95 / Math.max(0.01, box.max.y - box.min.y);
        root.scale.setScalar(sc);
        root.position.y = -box.min.y * sc;
        glb = new THREE.Group();
        glb.add(root);
        scene.add(glb);
        mixer = new THREE.AnimationMixer(root);
        for (const c of g.animations) actions[c.name] = mixer.clipAction(c);
        actions.idle?.play();
        curAct = "idle";
      }, undefined, () => { failed = true; });
    }
    let rig: Rig | null = null;
    let lastKey = "";
    let yaw = 0.5;
    let dragging = false;
    let lastX = 0;
    const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!dragging) return; yaw += (e.clientX - lastX) * 0.012; lastX = e.clientX; };
    const up = () => { dragging = false; };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointercancel", up);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      const pr = renderer.getPixelRatio();
      target.setSize(Math.floor(w * pr), Math.floor(h * pr));
      shader.uniforms.res.value.set(w * pr, h * pr);
      shader.uniforms.cell.value = CELL * pr;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      if (modelUrl && !failed) {
        if (!glb || !mixer) return;
        if (!dragging) yaw += dt * 0.45;
        glb.rotation.y = yaw;
        const want = st.walking ? "walk" : "idle";
        if (want !== curAct && actions[want]) { actions[want].reset().play(); actions[curAct]?.crossFadeTo(actions[want], 0.25, false); curAct = want; }
        mixer.update(dt);
        const sk = JSON.stringify(st.slots ?? {});
        if (sk !== lastSlots) {
          lastSlots = sk;
          glb.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat.name === "Procedural dark glasses frame") { m.visible = st.slots?.glasses !== false; }
            const slot = GLB_SLOT[mat.name];
            if (slot === "tie") m.visible = !st.slots?.noTie;
            const col = slot ? (st.slots?.[slot] as number | undefined) : undefined;
            if (col !== undefined) mat.color.setHex(col);
            mat.emissive = mat.color.clone();
            mat.emissiveIntensity = 0.85;
          });
        }
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(post, postCam);
        return;
      }
      if (st.bust) {
        camera.fov = 22;
        camera.position.set(0, 1.5, 4.6);
        camera.lookAt(0, 1.4, 0);
        camera.updateProjectionMatrix();
      }
      const k = JSON.stringify(st.look);
      if (k !== lastKey) {
        if (rig) scene.remove(rig.group);
        rig = buildPerson(st.look);
        rig.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && (m as THREE.MeshBasicMaterial).isMeshBasicMaterial) o.visible = false; else if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) (m as THREE.MeshStandardMaterial).emissiveIntensity = 0.7; });
        rig.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
        scene.add(rig.group);
        lastKey = k;
      }
      if (!rig) return;
      // a bust sweeps slowly from side to side like a scan; a full figure turns on a turntable
      if (!dragging) { if (st.bust) yaw = Math.sin(now / 1000 * 0.55) * 1.15; else yaw += dt * 0.45; }
      rig.group.rotation.y = yaw;
      const moving = st.walking;
      if (moving) rig.phase += dt * 6.5;
      const s = Math.sin(rig.phase);
      const c = Math.cos(rig.phase);
      const sw = moving ? 0.5 : 0;
      const t = now / 1000;
      const carry = (rig.group.userData.carry as number) ?? 1;
      rig.legL.rotation.x = s * sw;
      rig.legR.rotation.x = -s * sw;
      rig.kneeL.rotation.x = 0.06 + (moving ? 0.75 * Math.max(0, -c) : 0);
      rig.kneeR.rotation.x = 0.06 + (moving ? 0.75 * Math.max(0, c) : 0);
      const idle = !moving;
      // standing like a person: breathing, weight on one leg, loose hanging arms, a head that looks around
      const sk = st.stance === "upright" ? { lean: 0.0, arm: 0.07, sway: 0.5, head: 0.5 } : st.stance === "slouch" ? { lean: 0.12, arm: 0.16, sway: 1.1, head: 0.8 } : st.stance === "still" ? { lean: -0.02, arm: 0.04, sway: 0.2, head: 0.25 } : { lean: 0.05, arm: 0.11, sway: 0.8, head: 1 };
      const breath = Math.sin(t * 1.7);
      const shift = Math.sin(t * 0.37) * sk.sway;
      const wander = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.71 + 1.3) * 0.4;
      rig.legL.rotation.x = moving ? s * sw : 0.02 + Math.max(0, shift) * 0.05;
      rig.legR.rotation.x = moving ? -s * sw : 0.02 + Math.max(0, -shift) * 0.05;
      rig.legL.rotation.z = idle ? 0.02 + Math.max(0, shift) * 0.03 : 0;
      rig.legR.rotation.z = idle ? -0.02 - Math.max(0, -shift) * 0.03 : 0;
      rig.kneeL.rotation.x = 0.06 + (moving ? 0.75 * Math.max(0, -c) : Math.max(0, shift) * 0.12);
      rig.kneeR.rotation.x = 0.06 + (moving ? 0.75 * Math.max(0, c) : Math.max(0, -shift) * 0.12);
      rig.armL.rotation.x = moving ? -s * sw * 0.8 : Math.sin(t * 0.9) * 0.02 + 0.03;
      rig.armR.rotation.x = moving ? s * sw * 0.8 * carry : Math.sin(t * 0.9 + 1) * 0.02 + 0.03;
      rig.armL.rotation.z = idle ? sk.arm + breath * 0.008 : 0;
      rig.armR.rotation.z = idle ? -sk.arm - breath * 0.008 : 0;
      rig.elbowL.rotation.x = -(moving ? 0.2 + 0.35 * Math.max(0, s) : 0.12 + sk.lean * 0.4);
      rig.elbowR.rotation.x = -(moving ? 0.2 + 0.35 * Math.max(0, -s) : 0.14 + sk.lean * 0.4) - (carry < 1 ? 0.3 : 0);
      rig.torso.rotation.y = moving ? -s * 0.12 : wander * 0.05 * sk.head;
      rig.torso.rotation.x = moving ? 0.1 : sk.lean + breath * 0.008;
      rig.torso.rotation.z = moving ? 0.04 : -shift * 0.035;
      rig.torso.scale.set(1.05 + breath * 0.006, 1 + breath * 0.012, 1.08);
      rig.head.rotation.y = moving ? s * 0.05 : wander * 0.22 * sk.head;
      rig.head.rotation.x = moving ? 0 : -sk.lean * 0.5 + Math.sin(t * 0.52 + 0.7) * 0.04 * sk.head;
      rig.head.rotation.z = moving ? 0 : Math.sin(t * 0.31) * 0.05 * sk.head + shift * 0.02;
      rig.group.position.y = moving ? Math.abs(s) * 0.03 : 0;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(post, postCam);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [modelUrl]);

  return <div ref={hostRef} className={className} />;
}
