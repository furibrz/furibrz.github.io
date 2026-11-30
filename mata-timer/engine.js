// 3D exercise figure engine: rigged human (Mixamo skeleton), analytic IK, muscle highlights.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const vv = (a) => Array.isArray(a) ? V(a[0], a[1], a[2]) : a.clone();
const lerpV = (a, b, t) => vv(a).lerp(vv(b), t);
const RAD = Math.PI / 180;

// rotation matrix from (y = dir, z-ish = pole) basis
function basisYP(dir, pole) {
  const y = dir.clone().normalize();
  let x = new THREE.Vector3().crossVectors(y, pole);
  if (x.lengthSq() < 1e-8) x = new THREE.Vector3().crossVectors(y, V(0, 0, 1));
  if (x.lengthSq() < 1e-8) x = V(1, 0, 0);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z);
}
// basis from forward (z) and up (y)
function basisFU(f, u) {
  const z = f.clone().normalize();
  let x = new THREE.Vector3().crossVectors(u, z);
  if (x.lengthSq() < 1e-8) x = new THREE.Vector3().crossVectors(V(0, 1, 0), z);
  x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z);
}
const qFromM = (m) => new THREE.Quaternion().setFromRotationMatrix(m);
function qMapBasis(mTarget, mBind) { // R = target * bind^T
  const r = mTarget.clone().multiply(mBind.clone().transpose());
  return qFromM(r);
}

export class Rig {
  constructor(gltf) {
    this.root = gltf.scene;
    this.b = {};
    this.root.traverse((o) => { if (o.isBone) this.b[o.name.replace('mixamorig', '')] = o; });
    this.root.updateMatrixWorld(true);
    this.bind = {};
    for (const [k, bone] of Object.entries(this.b)) this.bind[k] = { q: bone.quaternion.clone(), p: bone.position.clone(), wp: bone.getWorldPosition(V()) };
    const W = (n) => this.bind[n].wp;
    this.L = {
      thigh: W('LeftUpLeg').distanceTo(W('LeftLeg')), shin: W('LeftLeg').distanceTo(W('LeftFoot')),
      upper: W('LeftArm').distanceTo(W('LeftForeArm')), fore: W('LeftForeArm').distanceTo(W('LeftHand')),
      hipToJoint: W('LeftUpLeg').clone().sub(W('Hips')),
    };
    this.meshes = [];
    this.root.traverse((o) => { if (o.isSkinnedMesh) { this.meshes.push(o); o.castShadow = true; o.frustumCulled = false; } });
  }
  wpos(n) { return this.b[n].getWorldPosition(V()); }
  wq(n) { return this.b[n].getWorldQuaternion(new THREE.Quaternion()); }
  setWorldQ(n, q) {
    const bone = this.b[n];
    const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(pq.invert().multiply(q));
    bone.updateMatrixWorld(true);
  }
  reset() { for (const [k, bone] of Object.entries(this.b)) { bone.quaternion.copy(this.bind[k].q); bone.position.copy(this.bind[k].p); } this.root.updateMatrixWorld(true); }

  // pelvis: f = belly direction, u = toward head
  setRoot(pos, f, u) {
    const q = qFromM(basisFU(vv(f), vv(u)));
    this.setWorldQ('Hips', q);
    const hips = this.b.Hips;
    hips.position.copy(hips.parent.worldToLocal(vv(pos)));
    hips.updateMatrixWorld(true);
    this.pelvisQ = q;
  }
  translateRoot(delta) {
    const hips = this.b.Hips;
    const w = hips.getWorldPosition(V()).add(vv(delta));
    hips.position.copy(hips.parent.worldToLocal(w)); hips.updateMatrixWorld(true);
  }
  // place pelvis so that the midpoint of the hip joints lands on `p`
  setRootByHipJoints(p, f, u) {
    this.setRoot(V(0, 0, 0), f, u);
    const mid = this.wpos('LeftUpLeg').add(this.wpos('RightUpLeg')).multiplyScalar(0.5);
    const off = this.wpos('Hips').sub(mid);
    this.setRoot(vv(p).add(off), f, u);
  }
  // spine flex (+ forward), side bend (+ toward the left), twist (+ turns chest to the left); degrees, spread over 3 bones
  setSpine(flex = 0, side = 0, twist = 0, w = [0.3, 0.35, 0.35]) {
    ['Spine', 'Spine1', 'Spine2'].forEach((n, i) => {
      const e = new THREE.Euler(flex * w[i] * RAD, twist * w[i] * RAD, -side * w[i] * RAD, 'XYZ');
      this.b[n].quaternion.copy(this.bind[n].q).multiply(new THREE.Quaternion().setFromEuler(e));
    });
    this.b.Hips.updateMatrixWorld(true);
  }
  setNeck(flex = 0, side = 0, twist = 0, headFlex = 0) {
    this.b.Neck.quaternion.copy(this.bind.Neck.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(flex * 0.55 * RAD, twist * 0.5 * RAD, -side * 0.6 * RAD)));
    this.b.Head.quaternion.copy(this.bind.Head.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((flex * 0.45 + headFlex) * RAD, twist * 0.5 * RAD, -side * 0.4 * RAD)));
    this.b.Neck.updateMatrixWorld(true);
  }
  setShrug(side, deg) { // raise the shoulder girdle
    const n = side === 'L' ? 'LeftShoulder' : 'RightShoulder';
    const s = side === 'L' ? 1 : -1;
    this.b[n].quaternion.copy(this.bind[n].q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * deg * RAD)));
    this.b[n].updateMatrixWorld(true);
  }

  // two-bone IK. kind: 'leg' | 'arm'
  ik(side, kind, target, pole, opts = {}) {
    const S = side === 'L' ? 'Left' : 'Right', sg = side === 'L' ? 1 : -1;
    const [a, b, c] = kind === 'leg' ? [S + 'UpLeg', S + 'Leg', S + 'Foot'] : [S + 'Arm', S + 'ForeArm', S + 'Hand'];
    const l1 = kind === 'leg' ? this.L.thigh : this.L.upper, l2 = kind === 'leg' ? this.L.shin : this.L.fore;
    const bindDir = kind === 'leg' ? V(0, -1, 0) : V(sg, 0, 0);
    const bindPole = kind === 'leg' ? V(0, 0, 1) : V(0, 0, -1);
    const mBind = basisYP(bindDir, bindPole);
    const A = this.wpos(a), T = vv(target);
    let d = T.clone().sub(A); let dist = d.length();
    dist = Math.min(dist, (l1 + l2) * 0.9995); d.normalize();
    const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
    const P = vv(pole).normalize();
    const pPerp = P.clone().sub(d.clone().multiplyScalar(P.dot(d))).normalize(); // pole projected
    const dir1 = d.clone().multiplyScalar(Math.cos(ang)).add(pPerp.clone().multiplyScalar(Math.sin(ang)));
    const mid = A.clone().add(dir1.clone().multiplyScalar(l1));
    const end = A.clone().add(d.clone().multiplyScalar(dist));
    const dir2 = end.clone().sub(mid).normalize();
    // hinge axis shared by both bones
    const m1 = basisYP(dir1, pPerp.clone().sub(dir1.clone().multiplyScalar(pPerp.dot(dir1))));
    const hinge = new THREE.Vector3().setFromMatrixColumn(m1, 0);
    const z2 = new THREE.Vector3().crossVectors(hinge, dir2).normalize();
    const m2 = new THREE.Matrix4().makeBasis(hinge, dir2, z2);
    // basisYP for the bind pose gives (x, y, z) with z toward the pole: align the same way
    this.setWorldQ(a, qMapBasis(m1, mBind));
    this.setWorldQ(b, qMapBasis(m2, mBind));
    // end effector orientation
    if (kind === 'leg' && opts.toe) {
      const up = vv(opts.up || [0, 1, 0]);
      this.setWorldQ(c, qMapBasis(basisFU(vv(opts.toe), up), basisFU(V(0, 0, 1), V(0, 1, 0))));
    }
    if (kind === 'arm' && opts.fingers) {
      const palm = vv(opts.palm || [0, -1, 0]); // palm normal
      // bind: fingers along ±X, palm facing down (-Y)
      const mT = basisFU(vv(opts.fingers), palm.clone().negate());
      const mB = basisFU(V(sg, 0, 0), V(0, 1, 0));
      this.setWorldQ(c, qMapBasis(mT, mB));
    }
    return { mid, end };
  }
  // fingers: 0 = flat, 1 = fist
  setGrip(side, amt) {
    const S = side === 'L' ? 'Left' : 'Right', sg = side === 'L' ? 1 : -1;
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i <= 3; i++) {
      const n = `${S}Hand${f}${i}`; if (!this.b[n]) continue;
      this.b[n].quaternion.copy(this.bind[n].q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -sg * amt * (i === 1 ? 70 : 85) * RAD)));
    }
  }
}

// ---------------- muscle highlight (computed on the bind pose) ----------------
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// region: c center (x uses |x| when sym), r radii, n preferred normal (optional), side 'L'|'R'|null
const MUSCLES = {
  abs: { c: [0, 1.12, 0.1], r: [0.075, 0.17, 0.12], n: [0, 0, 1], sym: false },
  obliques: { c: [0.125, 1.13, 0.03], r: [0.065, 0.13, 0.12], n: [1, 0, 0.4], sym: true },
  chest: { c: [0.095, 1.36, 0.1], r: [0.1, 0.075, 0.1], n: [0, 0, 1], sym: true },
  delts: { c: [0.2, 1.42, 0], r: [0.065, 0.07, 0.08], sym: true },
  traps: { c: [0.085, 1.475, -0.03], r: [0.085, 0.05, 0.08], n: [0, 1, -0.6], sym: true },
  upperback: { c: [0.07, 1.33, -0.1], r: [0.1, 0.11, 0.1], n: [0, 0, -1], sym: true },
  lowback: { c: [0.04, 1.1, -0.1], r: [0.055, 0.14, 0.1], n: [0, 0, -1], sym: true },
  glutes: { c: [0.085, 0.93, -0.09], r: [0.1, 0.1, 0.1], n: [0, -0.2, -1], sym: true },
  quads: { c: [0.09, 0.74, 0.06], r: [0.075, 0.21, 0.08], n: [0, 0, 1], sym: true },
  hamstrings: { c: [0.085, 0.72, -0.05], r: [0.07, 0.2, 0.08], n: [0, 0, -1], sym: true },
  hipflexors: { c: [0.085, 0.93, 0.08], r: [0.07, 0.085, 0.08], n: [0, 0, 1], sym: true },
  adductors: { c: [0.04, 0.82, 0], r: [0.045, 0.13, 0.09], n: [-1, 0, 0], sym: true },
  calves: { c: [0.085, 0.36, -0.05], r: [0.06, 0.12, 0.07], n: [0, 0, -1], sym: true },
  neckback: { c: [0, 1.53, -0.05], r: [0.06, 0.06, 0.06], n: [0, 0, -1], sym: false },
  neckfront: { c: [0, 1.52, 0.03], r: [0.05, 0.055, 0.05], n: [0, 0, 1], sym: false },
  neckside: { c: [0.05, 1.5, -0.01], r: [0.045, 0.07, 0.06], n: [1, 0.3, 0], sym: true },
};
export function muscleWeights(geom, list) {
  const pos = geom.attributes.position, nor = geom.attributes.normal, n = pos.count;
  const w = new Float32Array(n);
  const P = V(), N = V();
  for (const spec of list) {
    const [name, side] = spec.split('.');
    const M = MUSCLES[name]; if (!M) continue;
    const pn = M.n ? vv(M.n).normalize() : null;
    for (let i = 0; i < n; i++) {
      P.fromBufferAttribute(pos, i); N.fromBufferAttribute(nor, i);
      if (side === 'L' && P.x < 0) continue; if (side === 'R' && P.x > 0) continue;
      const sx = M.sym ? Math.sign(P.x || 1) : 1;
      const dx = (M.sym ? Math.abs(P.x) : P.x) - M.c[0], dy = P.y - M.c[1], dz = P.z - M.c[2];
      const d = Math.sqrt((dx / M.r[0]) ** 2 + (dy / M.r[1]) ** 2 + (dz / M.r[2]) ** 2);
      let k = 1 - smooth(0.55, 1, d);
      if (pn) { const nd = N.x * pn.x * sx + N.y * pn.y + N.z * pn.z; k *= smooth(-0.05, 0.45, nd); }
      if (k > w[i]) w[i] = k;
    }
  }
  return w;
}

// ---------------- scene ----------------
export async function createStage(opts = {}) {
  opts = { ...opts };
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: !!opts.preserve });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.bg || '#F6F4F0');
  const camera = new THREE.PerspectiveCamera(14, 1.6, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xffffff, opts.ground ?? 0xd9d2c5, opts.hemi ?? 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(-2.2, 4.5, 4); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -2.5; key.shadow.camera.right = 2.5; key.shadow.camera.top = 2.5; key.shadow.camera.bottom = -1; key.shadow.radius = 6; key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7); rim.position.set(3, 2, -3); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: opts.shadow ?? 0.16 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(20, 0.004), new THREE.MeshBasicMaterial({ color: 0xcfc8bb }));
  line.visible = false;
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.008, 0.62), new THREE.MeshStandardMaterial({ color: opts.matColor ?? 0xe4ddd1, roughness: 0.95 }));
  mat.position.y = 0.004; mat.receiveShadow = true; scene.add(mat);
  const props = new THREE.Group(); scene.add(props);

  let gltf;
  if (opts.modelData) gltf = await new GLTFLoader().parseAsync(opts.modelData, './');
  else gltf = await new GLTFLoader().loadAsync(opts.model || './model/xbot.glb');
  const rig = new Rig(gltf);
  scene.add(rig.root);
  const base = new THREE.Color(opts.skin || '#D8D4CD'), hot = new THREE.Color(opts.hot || '#E2452B');
  const parts = rig.meshes.map((m) => {
    m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
    const colors = new Float32Array(m.geometry.attributes.position.count * 3);
    m.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { m, colors, cache: {} };
  });
  function highlight(list = []) {
    const key = list.join(',');
    const c = new THREE.Color();
    for (const pt of parts) {
      const w = pt.cache[key] || (pt.cache[key] = muscleWeights(pt.m.geometry, list));
      for (let i = 0; i < w.length; i++) { c.copy(base).lerp(hot, w[i] * 0.92); pt.colors[i * 3] = c.r; pt.colors[i * 3 + 1] = c.g; pt.colors[i * 3 + 2] = c.b; }
      pt.m.geometry.attributes.color.needsUpdate = true;
    }
  }
  highlight([]);

  function setProps(p = {}, box) {
    props.clear();
    mat.visible = p.mat !== false;
    if (box) { const c = box.getCenter(V()); const s = box.getSize(V()); mat.position.x = c.x; mat.scale.x = Math.max(1, (s.x + 0.25) / 1.9); }
    const pm = new THREE.MeshStandardMaterial({ color: opts.propColor ?? 0xece7de, roughness: 0.9 });
    if (p.wall != null) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.6, 1.6), pm); w.position.set(p.wall - 0.03, 1.3, 0); w.receiveShadow = true; props.add(w); }
    if (p.step) { const [x0, x1, h] = p.step; const s = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, 0.5), pm); s.position.set((x0 + x1) / 2, h / 2, 0); s.castShadow = s.receiveShadow = true; props.add(s); }
    if (p.door != null) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.2, 0.14), pm); d.position.set(p.door, 1.1, p.doorZ ?? 0.32); d.castShadow = d.receiveShadow = true; props.add(d); }
  }

  function frame(box, aspect, pad = 1.14) {
    const c = box.getCenter(V()), s = box.getSize(V());
    const vfov = camera.fov * RAD;
    const h = Math.max(s.y, s.x / aspect) * pad;
    const dist = h / 2 / Math.tan(vfov / 2);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const az = (opts.az ?? 14) * RAD, el = (opts.el ?? 7) * RAD, D = dist + 0.5;
    camera.position.set(c.x + Math.sin(az) * Math.cos(el) * D, c.y + Math.sin(el) * D, c.z + Math.cos(az) * Math.cos(el) * D);
    camera.lookAt(c.x, c.y, c.z);
  }
  return { renderer, scene, camera, rig, highlight, setProps, frame, THREE, opts };
}

// bounding box of the skeleton in its current pose
export function poseBox(rig, focus) {
  const box = new THREE.Box3();
  const all = ['Hips', 'Head', 'HeadTop_End', 'LeftHand', 'RightHand', 'LeftHandMiddle4', 'RightHandMiddle4', 'LeftToe_End', 'RightToe_End', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm', 'Spine2', 'LeftArm', 'RightArm'];
  const upper = ['Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftHandMiddle4', 'RightHandMiddle4'];
  const head = ['Spine2', 'Neck', 'Head', 'HeadTop_End', 'LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder'];
  const list = focus === 'upper' ? upper : focus === 'head' ? [...head, ...(rig._extraFocus || [])] : all;
  for (const n of list) if (rig.b[n]) box.expandByPoint(rig.wpos(n));
  box.expandByScalar(0.1);
  if (focus === 'head') box.expandByScalar(0.08);
  if (!focus) box.min.y = Math.min(box.min.y, 0);
  return box;
}
export { V, vv, lerpV };
