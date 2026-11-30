// Exercise poses for the 3D rig. Each build(rig, t) sets the body for t in [0,1] (0 = start, 1 = end).
// World: x to the right of the screen, y up, z toward the camera. Floor at y = 0.
import { V, vv, lerpV } from './engine.js';
const RAD = Math.PI / 180;
const dirA = (deg) => V(Math.cos(deg * RAD), Math.sin(deg * RAD), 0);
const lerp = (a, b, t) => a + (b - a) * t;
const nl = (a, b, t) => lerpV(a, b, t).normalize();
const N = { L: 'Left', R: 'Right' };
const SH = (r, S) => r.wpos(N[S] + 'Arm');
const HJ = (r, S) => r.wpos(N[S] + 'UpLeg');
const KN = (r, S) => r.wpos(N[S] + 'Leg');
const AN = (r, S) => r.wpos(N[S] + 'Foot');
const HEAD = (r) => r.wpos('Head');
const add = (a, b) => vv(a).add(vv(b));
const scl = (v, k) => vv(v).multiplyScalar(k);
// leg / arm by sagittal angles (degrees in the screen plane), z kept at the joint's depth (+ dz)
function fkLeg(r, S, th, sh, o = {}, dz = 0) {
  const h = HJ(r, S), k = add(h, scl(dirA(th), r.L.thigh)), a = add(k, scl(dirA(sh), r.L.shin));
  k.z += dz * 0.5; a.z += dz;
  let pole = k.clone().sub(h.clone().lerp(a, 0.5)); if (pole.lengthSq() < 1e-6) pole = o.pole || V(0, 0, 1);
  return r.ik(S, 'leg', a, o.pole && pole.lengthSq() < 1e-4 ? o.pole : pole, o);
}
function fkArm(r, S, ua, fa, o = {}, dz = 0) {
  const s = SH(r, S), e = add(s, scl(dirA(ua), r.L.upper)), w = add(e, scl(dirA(fa), r.L.fore));
  e.z += dz * 0.5; w.z += dz;
  let pole = e.clone().sub(s.clone().lerp(w, 0.5)); if (pole.lengthSq() < 1e-6) pole = o.pole || V(0, -1, 0);
  return r.ik(S, 'arm', w, pole, o);
}
const prone = (x, y, tilt = 0) => ({ p: V(x, y, 0), f: dirA(270 - tilt), u: dirA(180 - tilt) });
const supine = (x, y, tilt = 0) => ({ p: V(x, y, 0), f: dirA(90 - tilt), u: dirA(180 - tilt) });
const facingLeft = (lean = 0) => ({ f: dirA(180 - lean), u: dirA(90 + lean) });
const root = (r, R) => r.setRootByHipJoints(R.p, R.f, R.u);
const sideZ = (S) => (S === 'L' ? 1 : -1);

export const P3 = {};

// =============== CORE ===============
P3.hollow = {
  hl: ['abs'], anim: false,
  labels: [{ a: 'Spine', t: 'lędźwie dociśnięte', at: [0.42, 0.18] }, { a: 'LeftFoot', t: 'nogi nisko', at: [0.86, 0.3] }],
  build(r) {
    r.reset(); root(r, supine(0.22, 0.1, 6)); r.setSpine(26, 0, 0); r.setNeck(16, 0, 0);
    for (const S of ['L', 'R']) {
      const s = SH(r, S);
      r.ik(S, 'arm', add(s, V(-0.52, 0.16, sideZ(S) * 0.05)), V(0, -1, 0), { fingers: V(-0.95, 0.3, 0), palm: V(0, 0, -sideZ(S)) });
      fkLeg(r, S, 18, 18, { toe: V(0.92, 0.4, 0), up: V(-0.4, 0.92, 0), pole: V(0, 1, 0) });
    }
  },
};
P3.deadbug = {
  hl: ['abs'],
  labels: [{ a: 'Spine', t: 'lędźwie przy macie', at: [0.4, 0.16] }, { a: 'RightFoot', t: 'powoli, przeciwna ręka i noga', at: [0.8, 0.12] }],
  build(r, t) {
    r.reset(); root(r, supine(0.25, 0.1)); r.setSpine(0, 0, 0); r.setNeck(8, 0, 0);
    // left arm (far) goes overhead, right leg (near) extends
    const sL = SH(r, 'L'), sR = SH(r, 'R');
    r.ik('R', 'arm', add(sR, V(0, 0.55, 0)), V(1, 0, 0), { fingers: V(0, 1, 0), palm: V(0, 0, 1) });
    r.ik('L', 'arm', lerpV(add(sL, V(0, 0.55, 0)), add(sL, V(-0.54, 0.06, 0)), t), nl(V(1, 0, 0), V(0, -1, 0), t), { fingers: nl(V(0, 1, 0), V(-1, 0.1, 0), t), palm: V(0, 0, -1) });
    fkLeg(r, 'L', 92, 2, { toe: V(0.1, 1, 0), up: V(-1, 0.1, 0) });
    fkLeg(r, 'R', lerp(92, 6, t), lerp(2, 4, t), { toe: V(0.1, 1, 0), up: V(-1, 0.1, 0) });
  },
};
P3.plank = {
  hl: ['abs', 'obliques'], anim: false,
  labels: [{ a: 'Hips', t: 'biodra w linii barki-pięty', at: [0.55, 0.12] }, { a: 'LeftForeArm', t: 'łokcie pod barkami', at: [0.12, 0.22] }],
  build(r) {
    const a = 6.5;
    r.reset(); root(r, prone(0.3, 0.27, a)); r.setSpine(0, 0, 0); r.setNeck(-14, 0, 0);
    r.translateRoot(V(0, 0.335 - SH(r, 'L').y, 0));
    const u = dirA(180 - a);
    for (const S of ['L', 'R']) {
      const s = SH(r, S);
      r.ik(S, 'arm', V(s.x - 0.27, 0.05, s.z * 0.75), V(0.6, -1, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
      r.ik(S, 'leg', add(HJ(r, S), scl(u, -0.882)), V(0, -1, 0), { toe: V(-0.55, -0.83, 0), up: V(-0.83, 0.55, 0) });
    }
  },
};
P3.reverseCrunch = {
  hl: ['abs'],
  labels: [{ a: 'Hips', t: 'miednica odrywa się od maty', at: [0.62, 0.08] }],
  build(r, t) {
    r.reset();
    const R = supine(0.25, lerp(0.1, 0.15, t), lerp(0, -22, t)); root(r, R); r.setSpine(lerp(0, 18, t), 0, 0); r.setNeck(8, 0, 0);
    for (const S of ['L', 'R']) {
      const h = HJ(r, S);
      r.ik(S, 'arm', V(h.x + 0.02, 0.035, h.z + sideZ(S) * 0.16), V(0, 1, 0), { fingers: V(1, 0, 0), palm: V(0, -1, 0) });
      fkLeg(r, S, lerp(96, 122, t), lerp(12, 38, t), { toe: V(0.4, 0.9, 0), up: V(-0.9, 0.4, 0) });
    }
  },
};
P3.bridge = {
  hl: ['glutes', 'hamstrings'],
  labels: [{ a: 'Hips', t: 'ściśnij pośladki', at: [0.38, 0.06] }, { a: 'RightFoot', t: 'stopy pod kolanami', at: [0.82, 0.3] }],
  build(r, t) {
    r.reset();
    const hipA = V(0.18, 0.1, 0), hipB = V(0.15, 0.38, 0), shB = V(-0.27, 0.1, 0);
    const uB = shB.clone().sub(hipB).normalize();
    const u = nl(V(-1, 0, 0), uB, t), f = V(u.y, -u.x, 0);
    r.setRootByHipJoints(lerpV(hipA, hipB, t), f, u); r.setSpine(0, 0, 0); r.setNeck(lerp(6, 34, t), 0, 0);
    for (const S of ['L', 'R']) {
      const z = HJ(r, S).z;
      r.ik(S, 'leg', V(0.64, 0.084, z * 1.15), V(-0.3, 1, 0), { toe: V(1, 0, 0), up: V(0, 1, 0) });
      r.ik(S, 'arm', V(0.14, 0.035, z + sideZ(S) * 0.2), V(0, 1, 0), { fingers: V(1, 0, 0), palm: V(0, -1, 0) });
    }
  },
};
function quad(r, spine = 0, neck = -8) {
  const tilt = 10;
  r.reset(); r.setRootByHipJoints(V(0.32, 0.5, 0), dirA(270 - tilt), dirA(180 - tilt)); r.setSpine(spine, 0, 0); r.setNeck(neck, 0, 0);
}
function quadContacts(r) {
  quad(r);
  const c = {};
  for (const S of ['L', 'R']) { const s = SH(r, S), h = HJ(r, S); c['hand' + S] = V(s.x - 0.02, 0.05, s.z); c['ankle' + S] = V(h.x + 0.43, 0.075, h.z); }
  return c;
}
P3.birdDog = {
  hl: ['lowback', 'glutes.L', 'delts.R'],
  labels: [{ a: 'Spine1', t: 'plecy płaskie', at: [0.35, 0.86] }, { a: 'Hips', t: 'miednica się nie przechyla', at: [0.72, 0.8] }],
  build(r, t) {
    const c = quadContacts(r); quad(r);
    const u = dirA(170), sR = SH(r, 'R'), hL = HJ(r, 'L');
    r.ik('L', 'arm', c.handL, V(1, 0, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
    r.ik('R', 'arm', lerpV(c.handR, add(sR, add(scl(u, 0.55), V(0, 0.01, 0))), t), nl(V(1, 0, 0), V(0, -1, 0), t), { fingers: nl(V(-1, 0, 0), u, t), palm: V(0, -1, 0) });
    r.ik('R', 'leg', c.ankleR, V(-0.15, -1, 0), { toe: V(1, 0, 0), up: V(0, -1, 0) });
    r.ik('L', 'leg', lerpV(c.ankleL, add(hL, scl(u, -0.875)), t), V(-0.15, -1, 0), { toe: nl(V(1, 0, 0), V(0.05, -1, 0), t), up: nl(V(0, -1, 0), V(-1, 0.05, 0), t) });
  },
};
// side plank family: body faces the camera, lying on the right side
function sidePose(r, a) {
  r.reset(); r.setRootByHipJoints(V(0.25, 0.3, 0), V(0, 0, 1), dirA(180 - a)); r.setSpine(0, 0, 0); r.setNeck(0, 0, 0);
  r.translateRoot(V(-0.38 - SH(r, 'R').x, 0.335 - SH(r, 'R').y, 0));
}
function sideArms(r) {
  const sR = SH(r, 'R'), sL = SH(r, 'L');
  r.ik('R', 'arm', V(sR.x + 0.02, 0.05, sR.z + 0.26), V(1, -0.2, -0.4), { fingers: V(0, 0, 1), palm: V(0, -1, 0) });
  r.ik('L', 'arm', add(sL, V(0, 0.55, 0)), V(1, 0, 0), { fingers: V(0, 1, 0), palm: V(0, 0, 1) });
}
function sideFeet(r, a) { sidePose(r, a); const u = dirA(180 - a); return { L: add(HJ(r, 'L'), scl(u, -0.88)), R: add(HJ(r, 'R'), scl(u, -0.88)) }; }
P3.sidePlank = {
  hl: ['obliques'], anim: false,
  labels: [{ a: 'Hips', t: 'biodra wysoko, ciało w linii', at: [0.62, 0.2] }, { a: 'RightForeArm', t: 'łokieć pod barkiem', at: [0.2, 0.9] }],
  build(r) {
    const ft = sideFeet(r, 11); sidePose(r, 11); sideArms(r);
    for (const S of ['L', 'R']) r.ik(S, 'leg', ft[S], V(0, 0, 1), { toe: V(0, 0, 1), up: dirA(169) });
  },
};
P3.hipDips = {
  hl: ['obliques'],
  labels: [{ a: 'Hips', t: 'biodra w dół i z powrotem w górę', at: [0.62, 0.84] }],
  build(r, t) {
    const ft = sideFeet(r, 11); sidePose(r, lerp(11, -1, t)); sideArms(r);
    for (const S of ['L', 'R']) r.ik(S, 'leg', ft[S], V(0, 0, 1), { toe: V(0, 0, 1), up: dirA(169) });
  },
};
P3.sidePlankLeg = {
  hl: ['obliques', 'glutes.L'],
  labels: [{ a: 'LeftFoot', t: 'górna noga prosto w górę', at: [0.78, 0.86] }, { a: 'Hips', t: 'biodra nie opadają', at: [0.45, 0.2] }],
  build(r, t) {
    const ft = sideFeet(r, 11); sidePose(r, 11); sideArms(r);
    r.ik('R', 'leg', ft.R, V(0, 0, 1), { toe: V(0, 0, 1), up: dirA(169) });
    const hL = HJ(r, 'L'), dn = dirA(-11), up = dirA(79);
    r.ik('L', 'leg', add(hL, scl(nl(dn, add(dn, scl(up, 0.62)), t), 0.88)), V(0, 0, 1), { toe: V(0, 0, 1), up: dirA(169) });
  },
};
P3.bicycle = {
  hl: ['obliques', 'abs'],
  labels: [{ a: 'LeftForeArm', t: 'łokieć do przeciwnego kolana', at: [0.3, 0.88] }, { a: 'Spine', t: 'lędźwie przy macie', at: [0.62, 0.1] }],
  build(r, t) {
    r.reset(); root(r, supine(0.22, 0.1, 4)); r.setSpine(32, 0, lerp(-24, 24, t)); r.setNeck(18, 0, 0);
    const hd = HEAD(r);
    for (const S of ['L', 'R']) r.ik(S, 'arm', add(hd, V(-0.06, -0.02, sideZ(S) * 0.06)), V(0.3, 0.6, sideZ(S)), { fingers: V(0, 0, -sideZ(S)), palm: V(-1, 0.3, 0) });
    const kneeIn = [118, 20], ext = [16, 14];
    fkLeg(r, 'R', lerp(kneeIn[0], ext[0], t), lerp(kneeIn[1], ext[1], t), { toe: V(0.6, 0.8, 0), up: V(-0.8, 0.6, 0), pole: V(0, 1, 0) });
    fkLeg(r, 'L', lerp(ext[0], kneeIn[0], t), lerp(ext[1], kneeIn[1], t), { toe: V(0.6, 0.8, 0), up: V(-0.8, 0.6, 0), pole: V(0, 1, 0) });
  },
};
P3.shoulderTaps = {
  hl: ['obliques', 'abs'],
  labels: [{ a: 'Hips', t: 'biodra się nie bujają', at: [0.6, 0.86] }, { a: 'RightFoot', t: 'stopy szerzej = łatwiej', at: [0.86, 0.28] }],
  build(r, t) {
    const a = 17, u = dirA(180 - a);
    r.reset(); root(r, prone(0.33, 0.45, a)); r.setSpine(0, 0, 0); r.setNeck(-14, 0, 0);
    r.translateRoot(V(0, 0.585 - SH(r, 'L').y, 0));
    const sL = SH(r, 'L'), sR = SH(r, 'R');
    r.ik('R', 'arm', V(sR.x - 0.02, 0.05, sR.z), V(1, 0, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
    r.ik('L', 'arm', lerpV(V(sL.x - 0.02, 0.05, sL.z), add(sR, V(0.02, -0.06, 0.06)), t), nl(V(1, 0, 0), V(0.2, -1, 0.6), t), { fingers: nl(V(-1, 0, 0), V(0, 0.4, -1), t), palm: nl(V(0, -1, 0), V(1, 0, 0), t) });
    for (const S of ['L', 'R']) r.ik(S, 'leg', add(add(HJ(r, S), scl(u, -0.882)), V(0, 0, sideZ(S) * 0.08)), V(0, -1, 0), { toe: V(-0.55, -0.83, 0), up: V(-0.83, 0.55, 0) });
  },
};

// =============== POSTAWA ===============
function proneBase(r, spine = 0, neck = 0) { r.reset(); root(r, prone(0.33, 0.145)); r.setSpine(spine, 0, 0); r.setNeck(neck, 0, 0); }
function proneLegs(r, lift = 0) {
  for (const S of ['L', 'R']) { const h = HJ(r, S); r.ik(S, 'leg', V(h.x + 0.86, 0.085 + lift, h.z * 1.2), V(0, -1, 0), { toe: V(1, -0.15, 0), up: V(0.15, -1, 0) }); }
}
P3.yHold = {
  hl: ['upperback', 'traps', 'delts'],
  labels: [{ a: 'Spine2', t: 'łopatki w dół i do siebie', at: [0.45, 0.82] }, { a: 'LeftHand', t: 'ręce w Y, kciuki w górę', at: [0.1, 0.7] }],
  build(r, t) {
    proneBase(r, lerp(0, -14, t), lerp(-6, -14, t));
    for (const S of ['L', 'R']) {
      const s = SH(r, S);
      r.ik(S, 'arm', add(s, V(-0.47, lerp(-s.y + 0.05, 0.12, t), sideZ(S) * 0.24)), V(0, -1, 0), { fingers: V(-0.85, 0.1, sideZ(S) * 0.45), palm: V(0, -0.3, -sideZ(S)) });
    }
    proneLegs(r);
  },
};
P3.wHold = {
  hl: ['upperback', 'traps'],
  labels: [{ a: 'Spine2', t: 'ściśnij łopatki', at: [0.45, 0.82] }, { a: 'LeftForeArm', t: 'łokcie w tył, do bioder', at: [0.7, 0.7] }],
  build(r, t) {
    proneBase(r, lerp(0, -12, t), lerp(-6, -12, t));
    for (const S of ['L', 'R']) {
      const s = SH(r, S);
      r.ik(S, 'arm', add(s, V(-0.14, lerp(-s.y + 0.05, 0.1, t), sideZ(S) * 0.3)), V(1, lerp(-0.5, 0.4, t), sideZ(S) * 0.8), { fingers: V(-1, 0, sideZ(S) * 0.2), palm: V(0, -1, 0) });
    }
    proneLegs(r);
  },
};
P3.swimmers = {
  hl: ['upperback', 'lowback', 'delts'],
  labels: [{ a: 'LeftHand', t: 'ręce cały czas nad matą', at: [0.2, 0.75] }],
  build(r, t) {
    proneBase(r, -10, -12);
    for (const S of ['L', 'R']) {
      const s = SH(r, S), z = sideZ(S);
      const A = add(s, V(-0.5, 0.1, z * 0.22)), M = add(s, V(0.02, 0.12, z * 0.55)), B = add(s, V(0.5, 0.14, z * 0.18));
      const p = t < 0.5 ? lerpV(A, M, t * 2) : lerpV(M, B, (t - 0.5) * 2);
      const fg = t < 0.5 ? nl(V(-1, 0, z * 0.3), V(0, 0, z), t * 2) : nl(V(0, 0, z), V(1, 0, z * 0.2), (t - 0.5) * 2);
      r.ik(S, 'arm', p, V(0, -1, 0), { fingers: fg, palm: V(0, -1, 0) });
    }
    proneLegs(r);
  },
};
P3.superman = {
  hl: ['lowback', 'glutes', 'hamstrings'],
  labels: [{ a: 'Head', t: 'wzrok w matę', at: [0.12, 0.72] }, { a: 'Hips', t: 'pośladki napięte', at: [0.6, 0.82] }],
  build(r, t) {
    proneBase(r, lerp(0, -18, t), lerp(-4, -10, t));
    for (const S of ['L', 'R']) {
      const s = SH(r, S);
      r.ik(S, 'arm', add(s, V(-0.54, lerp(-s.y + 0.05, 0.16, t), sideZ(S) * 0.1)), V(0, -1, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
    }
    for (const S of ['L', 'R']) { const h = HJ(r, S); r.ik(S, 'leg', V(h.x + 0.86, lerp(0.085, 0.22, t), h.z * 1.2), V(0, -1, 0), { toe: V(1, -0.15, 0), up: V(0.15, -1, 0) }); }
  },
};
P3.catCow = {
  hl: ['lowback', 'upperback'],
  labels: [{ a: 'Spine1', t: 'wdech: brzuch w dół\nwydech: plecy w górę', at: [0.42, 0.88] }],
  build(r, t) {
    const c = quadContacts(r);
    quad(r, lerp(-22, 30, t), lerp(-28, 30, t));
    for (const S of ['L', 'R']) {
      r.ik(S, 'arm', c['hand' + S], V(1, 0, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
      r.ik(S, 'leg', c['ankle' + S], V(-0.15, -1, 0), { toe: V(1, 0, 0), up: V(0, -1, 0) });
    }
  },
};
function stand(r, x, lean = 0, hipY = 0.955) { const R = facingLeft(lean); r.reset(); r.setRootByHipJoints(V(x, hipY, 0), R.f, R.u); }
P3.doorway = {
  hl: ['chest.R', 'delts.R'], anim: false, props: { mat: false, door: 0.0, doorZ: -0.44 },
  labels: [{ a: 'RightHand', t: 'przedramię na framudze,\nłokieć na wysokości barku', at: [0.7, 0.88] }, { a: 'Spine2', t: 'czujesz w klatce', at: [0.16, 0.62] }],
  build(r) {
    stand(r, -0.12, 6, 0.93); r.setSpine(0, 0, -8); r.setNeck(0, 0, 0);
    r.ik('R', 'leg', V(-0.42, 0.084, -0.09), V(-1, 0, 0), { toe: V(-1, 0, -0.1), up: V(0, 1, 0) });
    r.ik('L', 'leg', V(0.2, 0.084, 0.09), V(-1, 0, 0), { toe: V(-1, 0, 0.05), up: V(0, 1, 0) });
    const sR = SH(r, 'R');
    r.ik('R', 'arm', V(-0.02, sR.y + 0.27, -0.44), V(0.2, -1, -0.4), { fingers: V(0, 1, 0), palm: V(1, 0, 0) });
    const sL = SH(r, 'L');
    r.ik('L', 'arm', add(sL, V(0.03, -0.54, 0.04)), V(1, 0, 0), { fingers: V(0, -1, 0), palm: V(0, 0, -1) });
  },
};
function upright(r, neck = 0, headFlex = 0, side = 0) {
  stand(r, 0, 0); r.setSpine(0, 0, 0); r.setNeck(neck, side, 0, headFlex);
  for (const S of ['L', 'R']) { const h = HJ(r, S); r.ik(S, 'leg', V(h.x + 0.01, 0.084, h.z), V(-1, 0, 0), { toe: V(-1, 0, sideZ(S) * 0.15), up: V(0, 1, 0) }); }
}
function hangArms(r) { for (const S of ['L', 'R']) { const s = SH(r, S); r.ik(S, 'arm', add(s, V(0.02, -0.54, sideZ(S) * 0.06)), V(1, 0, 0), { fingers: V(0, -1, 0), palm: V(0, 0, -sideZ(S)) }); } }
P3.chinTuck = {
  hl: ['neckfront'], props: { mat: false }, cam: { focus: 'head', az: -18, el: 4 },
  labels: [{ a: 'Head', t: 'broda prosto do tyłu', at: [0.2, 0.42] }],
  build(r, t) { upright(r, lerp(34, -8, t), lerp(-38, 12, t)); hangArms(r); },
};
P3.neckFlex = {
  hl: ['neckback', 'traps'], anim: false, props: { mat: false }, cam: { focus: 'upper', az: -24, el: 6 },
  labels: [{ a: 'LeftHand', t: 'tylko ciężar dłoni', at: [0.2, 0.84] }, { a: 'Neck', t: 'czujesz z tyłu karku', at: [0.82, 0.62] }],
  build(r) {
    upright(r, 34, 12);
    const hd = HEAD(r);
    for (const S of ['L', 'R']) r.ik(S, 'arm', add(hd, V(0.08, 0.06, sideZ(S) * 0.05)), V(-1, 0.2, sideZ(S) * 0.8), { fingers: V(0, 0, -sideZ(S)), palm: V(-0.6, -0.6, 0) });
  },
};
function frontStand(r) { r.reset(); r.setRootByHipJoints(V(0, 0.955, 0), V(0, 0, 1), V(0, 1, 0)); r.setSpine(0, 0, 0); }
P3.neckSide = {
  hl: ['neckside.L', 'traps.L'], anim: false, props: { mat: false }, cam: { focus: 'upper', az: 0, el: 4 },
  labels: [{ a: 'LeftArm', t: 'ten bark w dół', at: [0.82, 0.3] }, { a: 'RightHand', t: 'dłoń tylko dociąża', at: [0.18, 0.86] }],
  build(r) {
    frontStand(r); r.setNeck(0, -34, 0); r.setShrug('L', -6);
    for (const S of ['L', 'R']) { const h = HJ(r, S); r.ik(S, 'leg', V(h.x, 0.084, h.z), V(0, 0, 1), { toe: V(sideZ(S) * 0.1, 0, 1), up: V(0, 1, 0) }); }
    const hd = HEAD(r);
    r.ik('R', 'arm', add(hd, V(0.085, 0.05, 0.01)), V(-0.4, 1, 0.3), { fingers: V(0.3, -0.2, 0), palm: V(-1, 0, 0) });
    const sL = SH(r, 'L'); r.ik('L', 'arm', add(sL, V(0.05, -0.55, 0.02)), V(0, 0, -1), { fingers: V(0, -1, 0), palm: V(-1, 0, 0) });
  },
};
P3.shrugs = {
  hl: ['traps'], props: { mat: false }, cam: { focus: 'upper', az: 0, el: 4 },
  labels: [{ a: 'RightArm', t: 'barki do uszu,\npotem w dół i do tyłu', at: [0.18, 0.84] }],
  build(r, t) {
    frontStand(r); r.setNeck(0, 0, 0); r.setShrug('L', lerp(0, 24, t)); r.setShrug('R', lerp(0, 24, t));
    for (const S of ['L', 'R']) {
      const h = HJ(r, S); r.ik(S, 'leg', V(h.x, 0.084, h.z), V(0, 0, 1), { toe: V(sideZ(S) * 0.1, 0, 1), up: V(0, 1, 0) });
      const s = SH(r, S); r.ik(S, 'arm', add(s, V(sideZ(S) * 0.06, -0.54, 0)), V(0, 0, -1), { fingers: V(0, -1, 0), palm: V(-sideZ(S), 0, 0) });
    }
  },
};

// =============== PO BIEGANIU ===============
P3.hipFlexor = {
  hl: ['hipflexors.L', 'quads.L'], anim: false,
  labels: [{ a: 'Hips', t: 'pośladek napięty,\nmiednica podwinięta', at: [0.78, 0.7] }, { a: 'LeftUpLeg', t: 'czujesz z przodu biodra', at: [0.2, 0.32] }],
  build(r) {
    r.reset(); r.setRootByHipJoints(V(0.05, 0.45, 0), V(-1, 0, 0), V(-0.05, 1, 0)); r.setSpine(-4, 0, 0); r.setNeck(4, 0, 0);
    const hL = HJ(r, 'L'), hR = HJ(r, 'R');
    r.ik('L', 'leg', V(hL.x + 0.62, 0.075, hL.z), V(0, -1, 0.15), { toe: V(1, 0, 0), up: V(0, -1, 0) });
    r.ik('R', 'leg', V(hR.x - 0.47, 0.084, hR.z), V(-1, 0.3, 0), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    for (const S of ['L', 'R']) { const h = HJ(r, S); r.ik(S, 'arm', V(h.x - 0.06, h.y + 0.12, h.z * 1.9), V(1, 0, sideZ(S) * 0.4), { fingers: V(-0.3, -1, 0), palm: V(0, 0, sideZ(S)) }); }
  },
};
P3.quad = {
  hl: ['quads.L', 'hipflexors.L'], anim: false, props: { mat: false, wall: -0.62 },
  labels: [{ a: 'LeftLeg', t: 'kolana obok siebie', at: [0.8, 0.3] }, { a: 'LeftUpLeg', t: 'biodro lekko do przodu', at: [0.82, 0.6] }],
  build(r) {
    stand(r, 0, 0, 0.965); r.setSpine(0, 0, 0); r.setNeck(0, 0, 0);
    const hR = HJ(r, 'R'), hL = HJ(r, 'L');
    r.ik('R', 'leg', V(hR.x, 0.084, hR.z), V(-1, 0, 0), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    const ank = V(hL.x + 0.15, hL.y - 0.06, hL.z);
    r.ik('L', 'leg', ank, V(0.1, -1, 0), { toe: V(0.35, 0.94, 0), up: V(0.94, -0.35, 0) });
    const a = AN(r, 'L');
    r.ik('L', 'arm', add(a, V(0.02, 0.05, 0.06)), V(0.6, -0.2, 0.5), { fingers: V(0, 0, -1), palm: V(-1, 0, 0) });
    const sR = SH(r, 'R'); r.ik('R', 'arm', V(-0.58, sR.y - 0.02, sR.z - 0.05), V(0, -1, 0), { fingers: V(0, 1, 0), palm: V(-1, 0, 0) });
  },
};
P3.hamStanding = {
  hl: ['hamstrings.L', 'calves.L'], anim: false, props: { mat: false, step: [-0.82, -0.5, 0.18] },
  labels: [{ a: 'Spine1', t: 'plecy proste,\nskłon z bioder', at: [0.62, 0.9] }, { a: 'LeftToe_End', t: 'palce do siebie', at: [0.1, 0.55] }],
  build(r) {
    const lean = 38, u = dirA(90 + lean), f = V(-u.y, u.x, 0);
    r.reset(); r.setRootByHipJoints(V(0.02, 0.93, 0), f, u); r.setSpine(0, 0, 0); r.setNeck(-14, 0, 0);
    const hR = HJ(r, 'R'), hL = HJ(r, 'L');
    r.ik('R', 'leg', V(hR.x + 0.05, 0.084, hR.z), V(-1, 0, 0), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    r.ik('L', 'leg', V(-0.66, 0.18 + 0.075, hL.z), V(-0.3, 1, 0), { toe: V(-0.15, 1, 0), up: V(1, 0.15, 0) });
    const kL = KN(r, 'L');
    for (const S of ['L', 'R']) r.ik(S, 'arm', add(lerpV(HJ(r, 'L'), kL, 0.78), V(0.02, 0.07, sideZ(S) * 0.08)), V(1, 0.3, sideZ(S) * 0.6), { fingers: V(-0.6, -0.8, 0), palm: V(0, 0, -sideZ(S)) });
  },
};
P3.hamstring = {
  hl: ['hamstrings.R'], anim: false,
  labels: [{ a: 'RightHand', t: 'trzymaj za udem', at: [0.28, 0.66] }, { a: 'LeftLeg', t: 'druga noga płasko', at: [0.82, 0.32] }],
  build(r) {
    r.reset(); root(r, supine(0.12, 0.1)); r.setSpine(0, 0, 0); r.setNeck(6, 0, 0);
    const hR = HJ(r, 'R'), hL = HJ(r, 'L');
    r.ik('R', 'leg', add(hR, V(0.1, 0.875, 0)), V(-1, 0, 0), { toe: V(-1, 0.1, 0), up: V(-0.1, -1, 0) });
    r.ik('L', 'leg', V(hL.x + 0.87, 0.075, hL.z), V(0, 1, 0), { toe: V(0.1, 1, 0), up: V(-1, 0.1, 0) });
    const k = KN(r, 'R');
    for (const S of ['L', 'R']) r.ik(S, 'arm', add(lerpV(hR, k, 0.62), V(-0.06, 0, sideZ(S) * 0.07)), V(-0.2, 1, sideZ(S)), { fingers: V(0, 0, -sideZ(S)), palm: V(1, 0, 0) });
  },
};
P3.calf = {
  hl: ['calves.L'], anim: false, props: { mat: false, wall: -0.74 },
  labels: [{ a: 'LeftFoot', t: 'pięta na ziemi', at: [0.86, 0.22] }, { a: 'LeftLeg', t: 'tylna noga prosta', at: [0.86, 0.5] }],
  build(r) {
    const ang = 58, back = V(0.5, 0.084, 0.09);
    const hip = add(back, scl(dirA(180 - ang), 0.875));
    const u = dirA(180 - ang), uu = dirA(90 + (90 - ang)), f = V(-uu.y, uu.x, 0);
    r.reset(); r.setRootByHipJoints(V(hip.x, hip.y, 0), f, uu); r.setSpine(0, 0, 0); r.setNeck(-10, 0, 0);
    r.ik('L', 'leg', V(back.x, back.y, HJ(r, 'L').z), V(-1, 0, 0), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    r.ik('R', 'leg', V(-0.22, 0.084, HJ(r, 'R').z), V(-1, 0.2, 0), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    for (const S of ['L', 'R']) { const s = SH(r, S); r.ik(S, 'arm', V(-0.71, s.y + 0.02, s.z * 0.9), V(0.2, -1, 0), { fingers: V(0, 1, 0), palm: V(-1, 0, 0) }); }
  },
};
P3.downDog = {
  hl: ['hamstrings', 'calves'], anim: false,
  labels: [{ a: 'LeftFoot', t: 'pięty w stronę maty', at: [0.86, 0.24] }, { a: 'Hips', t: 'biodra w górę i do tyłu', at: [0.7, 0.92] }],
  build(r) {
    const hands = V(-0.62, 0.035, 0), hip = V(0.06, 0.84, 0);
    const u = hands.clone().sub(hip).normalize(), f = V(-u.y, u.x, 0).multiplyScalar(-1);
    r.reset(); r.setRootByHipJoints(hip, f.y < 0 ? f : f.clone().negate(), u); r.setSpine(0, 0, 0); r.setNeck(0, 0, 0);
    for (const S of ['L', 'R']) {
      const s = SH(r, S); r.ik(S, 'arm', V(hands.x, hands.y, s.z * 1.05), V(1, 0.2, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
      const h = HJ(r, S); r.ik(S, 'leg', V(0.5, 0.084, h.z), V(-1, 0.3, 0), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    }
  },
};
P3.figureFour = {
  hl: ['glutes.R'], anim: false,
  labels: [{ a: 'RightFoot', t: 'kostka na kolanie', at: [0.78, 0.82] }, { a: 'RightLeg', t: 'kolano na zewnątrz', at: [0.42, 0.8] }],
  build(r) {
    r.reset(); root(r, supine(0.18, 0.1)); r.setSpine(0, 0, 0); r.setNeck(6, 0, 0);
    const hL = HJ(r, 'L');
    r.ik('L', 'leg', V(hL.x + 0.46, 0.084, hL.z), V(-0.3, 1, 0), { toe: V(1, 0, 0), up: V(0, 1, 0) });
    const kL = KN(r, 'L');
    r.ik('R', 'leg', add(kL, V(-0.03, 0.07, 0.1)), V(0.1, 0.4, 1), { toe: V(0.2, 0.3, 1), up: V(-0.6, 0.8, 0) });
    for (const S of ['L', 'R']) { const h = HJ(r, S); r.ik(S, 'arm', V(h.x + 0.02, 0.035, h.z + sideZ(S) * 0.18), V(0, 1, 0), { fingers: V(1, 0, 0), palm: V(0, -1, 0) }); }
  },
};
P3.pigeon = {
  hl: ['glutes.L'], anim: false,
  labels: [{ a: 'Hips', t: 'biodra równo', at: [0.72, 0.62] }, { a: 'RightLeg', t: 'tylna noga prosto', at: [0.84, 0.3] }],
  build(r) {
    r.reset(); r.setRootByHipJoints(V(0.06, 0.2, 0), dirA(180 + 10), dirA(100)); r.setSpine(6, 0, 0); r.setNeck(-6, 0, 0);
    const hL = HJ(r, 'L'), hR = HJ(r, 'R');
    r.ik('L', 'leg', V(hR.x - 0.12, 0.07, hR.z - 0.06), V(-0.8, -0.3, 0.8), { toe: V(0.3, 0, -1), up: V(0, 1, 0) });
    r.ik('R', 'leg', V(hR.x + 0.85, 0.075, hR.z), V(0, -1, 0), { toe: V(1, 0, 0), up: V(0, -1, 0) });
    for (const S of ['L', 'R']) { const s = SH(r, S); r.ik(S, 'arm', V(s.x - 0.12, 0.035, s.z * 1.3), V(1, 0, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) }); }
  },
};
P3.seatedGlute = {
  hl: ['glutes.L'], anim: false,
  labels: [{ a: 'LeftLeg', t: 'kolano do przeciwnego barku', at: [0.24, 0.84] }, { a: 'Spine1', t: 'plecy proste', at: [0.8, 0.8] }],
  build(r) {
    r.reset(); r.setRootByHipJoints(V(0.3, 0.11, 0), dirA(180 + 6), dirA(96)); r.setSpine(0, 0, 18); r.setNeck(0, 0, 10);
    const hR = HJ(r, 'R'), hL = HJ(r, 'L');
    r.ik('R', 'leg', V(hR.x - 0.86, 0.07, hR.z), V(0, 1, 0), { toe: V(-0.15, 1, 0), up: V(1, 0.15, 0) });
    r.ik('L', 'leg', V(hL.x - 0.42, 0.084, hR.z - 0.13), V(-0.3, 1, 0.2), { toe: V(-1, 0, 0), up: V(0, 1, 0) });
    const kL = KN(r, 'L');
    r.ik('R', 'arm', add(kL, V(0.02, -0.07, 0.11)), V(0, -0.3, -1), { fingers: V(0, 0, -1), palm: V(-1, 0, 0) });
    r.ik('L', 'arm', V(hL.x + 0.24, 0.035, hL.z + 0.08), V(-1, 0, 0), { fingers: V(1, 0, 0), palm: V(0, -1, 0) });
  },
};
P3.kneeHug = {
  hl: ['glutes.R', 'lowback'], anim: false,
  labels: [{ a: 'RightLeg', t: 'kolano do klatki', at: [0.22, 0.8] }, { a: 'LeftLeg', t: 'druga noga prosto', at: [0.84, 0.36] }],
  build(r) {
    r.reset(); root(r, supine(0.2, 0.1)); r.setSpine(4, 0, 0); r.setNeck(6, 0, 0);
    const hL = HJ(r, 'L');
    fkLeg(r, 'R', 126, -6, { toe: V(0.5, 0.86, 0), up: V(-0.86, 0.5, 0) });
    r.ik('L', 'leg', V(hL.x + 0.87, 0.075, hL.z), V(0, 1, 0), { toe: V(0.1, 1, 0), up: V(-1, 0.1, 0) });
    const k = KN(r, 'R'), a = AN(r, 'R');
    for (const S of ['L', 'R']) r.ik(S, 'arm', add(lerpV(k, a, 0.22), V(0, 0.02, sideZ(S) * 0.07)), V(0.2, 0.3, sideZ(S)), { fingers: V(0, 0, -sideZ(S)), palm: V(-1, 0, 0) });
  },
};
P3.childPose = {
  hl: ['lowback', 'upperback'], anim: false,
  labels: [{ a: 'Hips', t: 'pośladki do pięt', at: [0.8, 0.7] }, { a: 'LeftHand', t: 'ręce daleko przed siebie', at: [0.18, 0.5] }],
  build(r) {
    r.reset(); r.setRootByHipJoints(V(0.16, 0.25, 0), dirA(270 + 4), dirA(180 + 4)); r.setSpine(16, 0, 0); r.setNeck(2, 0, 0);
    for (const S of ['L', 'R']) {
      const h = HJ(r, S);
      r.ik(S, 'leg', V(h.x + 0.06, 0.07, h.z), V(-1, -0.4, 0), { toe: V(1, 0, 0), up: V(0, -1, 0) });
      const s = SH(r, S); r.ik(S, 'arm', V(s.x - 0.5, 0.035, s.z * 1.1), V(0, 1, 0), { fingers: V(-1, 0, 0), palm: V(0, -1, 0) });
    }
  },
};
