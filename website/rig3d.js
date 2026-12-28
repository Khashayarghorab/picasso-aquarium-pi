// A 3D model of the fish camera: Raspberry Pi 4, cooler, camera and arm. Made from photos. Units are centimetres.
// z: forward (where the camera looks), y: up, x: to the side of the pins.
import * as THREE from './three/three.js?v=3';
const { RoundedBoxGeometry, mergeGeometries } = THREE;

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 11;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const canvasTexture = (w, h, draw, repeat) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t;
};

// ------------------------------------------------ materials
function materials() {
  // dark plastic with glitter, printed in thin layers
  const glitter = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#2b2b2e'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { c.fillStyle = `rgba(0,0,0,${rnd(.05, .22)})`; c.fillRect(0, y, w, 1.5); }
    for (let i = 0; i < 5200; i++) { const k = rnd(); c.fillStyle = k > .93 ? '#f3f3f6' : k > .6 ? '#8d8d94' : '#55555c'; c.fillRect(rnd(0, w), rnd(0, h), 1.6, 1.6); }
  }, [.22, .22]);
  const m = (o) => new THREE.MeshStandardMaterial(o);
  return {
    dark: m({ map: glitter, roughness: .5, metalness: .25 }), red: new THREE.MeshPhysicalMaterial({ color: 0x8c0a16, roughness: .36, clearcoat: .35, clearcoatRoughness: .4 }),
    black: m({ color: 0x0c0d0f, roughness: .55, metalness: .5 }), soft: m({ color: 0x101113, roughness: .85 }), steel: m({ color: 0xc9ccd0, roughness: .28, metalness: 1 }), gold: m({ color: 0xcaa75a, roughness: .3, metalness: 1 }),
    board: m({ color: 0x14623a, roughness: .5 }), white: m({ color: 0xe9e9ea, roughness: .5 }), blue: m({ color: 0x1b64c8, roughness: .5 }), copper: m({ color: 0xb8231c, roughness: .5 }),
  };
}

const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const box = (w, h, d, mat, x, y, z, r = 0) => mesh(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), mat, x, y, z);

// ------------------------------------------------ Raspberry Pi 4 (8.5 x 5.6 cm)
function board(M) {
  const g = new THREE.Group();
  g.add(box(5.6, .15, 8.5, M.board, 0, 0, 0));
  for (const x of [-2.45, 2.45]) for (const z of [-3.9, 1.9]) { const r = mesh(new THREE.TorusGeometry(.2, .07, 8, 24), M.gold, x, .08, z); r.rotation.x = Math.PI / 2; g.add(r); }
  // the chips, hidden under the cooler
  g.add(box(1.5, .12, 1.5, M.steel, -.1, .13, -1.3)); g.add(box(1.2, .1, 1.5, M.soft, -.1, .12, .55)); g.add(box(.7, .1, .7, M.soft, .3, .12, 2.1)); g.add(box(1.2, .14, 1, M.steel, .9, .14, -3.3)); g.add(box(2.2, .5, .28, M.white, -1.65, .3, .4)); // camera socket, between HDMI and sound
  for (let i = 0; i < 26; i++) g.add(box(.1, .07, .16, i % 3 ? M.soft : M.gold, rnd(-1.9, 1.9), .1, rnd(-3.8, 2.3)));
  // 40 pins on the long side
  g.add(box(.5, .25, 5.1, M.soft, 2.42, .2, -1)); const pin = new THREE.BoxGeometry(.06, .85, .06);
  for (let i = 0; i < 20; i++) for (const x of [2.3, 2.55]) g.add(mesh(pin, M.gold, x, .55, -3.4 + i * .254));
  // ports at the front: 2 x USB 2, 2 x USB 3 (blue), network
  const usb = (x, blue) => {
    g.add(box(1.32, 1.56, 1.75, M.steel, x, .86, 3.65));
    for (const y of [.47, 1.22]) { g.add(box(1.14, .52, .06, M.soft, x, y, 4.53)); g.add(box(.94, .16, .1, blue ? M.blue : M.soft, x, y + .06, 4.55)); for (const s of [-.28, .28]) g.add(box(.12, .1, .04, M.steel, x + s, y + .24, 4.57)); }
    const lip = box(1.44, 1.68, .08, M.steel, x, .86, 4.5); lip.scale.set(1, 1, 1); g.add(lip);
  };
  usb(-1.88, false); usb(-.05, true);
  g.add(box(1.6, 1.36, 2.1, M.steel, 1.78, .76, 3.5)); g.add(box(1.2, .95, .06, M.soft, 1.78, .72, 4.55)); g.add(box(.9, .1, .08, M.gold, 1.78, 1.05, 4.57));
  // the long side with power, two small HDMI and sound
  g.add(box(.75, .32, .9, M.steel, -2.55, .24, -3.1, .12)); g.add(box(.7, .3, .66, M.steel, -2.55, .23, -1.65)); g.add(box(.7, .3, .66, M.steel, -2.55, .23, -.3)); g.add(box(1.2, .6, .7, M.soft, -2.35, .38, 1.15));
  const jack = mesh(new THREE.CylinderGeometry(.3, .3, .3, 20), M.soft, -2.98, .4, 1.15); jack.rotation.z = Math.PI / 2; g.add(jack);
  const led = mesh(new THREE.BoxGeometry(.14, .1, .1), new THREE.MeshStandardMaterial({ color: 0xff2a10, emissive: 0xff2a10, emissiveIntensity: 6 }), -2.2, .14, -4.05); led.castShadow = false; g.add(led);
  const glow = new THREE.PointLight(0xff2412, 9, 9, 1.8); glow.position.set(-2.5, .7, -4.7); g.add(glow);
  return g;
}

function under(M) {                                   // the lower half of the cooler: a flat metal plate with ribs, below the board
  const g = new THREE.Group();
  g.add(box(5.76, .3, 8.5, M.black, 0, -.25, 0, .08));
  for (let i = 0; i < 9; i++) g.add(box(.22, .16, 8.2, M.black, -2.4 + i * .6, -.46, 0));
  return g;
}

function cooler(M) {                                  // black metal block with long ribs, and two small fans
  const g = new THREE.Group(), fans = [];
  // the left side has a gap at z .4, where the camera cable goes down to its socket
  g.add(box(2.45, .75, 6.7, M.black, .7, .55, -.85, .1)); g.add(box(2.15, .75, 4.32, M.black, -1.55, .55, -2.04, .1)); g.add(box(2.15, .75, 1.82, M.black, -1.55, .55, 1.59, .1));
  for (let i = 0; i < 7; i++) for (const [len, z] of [[4.22, -1.99], [1.72, 1.54]]) g.add(box(.16, .55, len, M.black, -2.45 + i * .3, 1.12, z));
  g.add(box(2.45, .42, 6.4, M.black, .72, 1.02, -.85, .08));
  const blade = new THREE.Shape(); blade.moveTo(.42, -.1); blade.quadraticCurveTo(.8, -.36, 1.12, -.12); blade.lineTo(1.06, .3); blade.quadraticCurveTo(.75, .02, .4, .16);
  const bg = new THREE.ExtrudeGeometry(blade, { depth: .05, bevelEnabled: false });
  for (const z of [-2.45, .55]) {
    const f = new THREE.Group(); f.position.set(.72, 1.25, z);
    const ring = mesh(new THREE.TorusGeometry(1.24, .09, 12, 56), M.soft); ring.rotation.x = Math.PI / 2; f.add(ring);
    const pit = mesh(new THREE.CylinderGeometry(1.2, 1.2, .06, 48), new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 1 }), 0, -.02, 0); f.add(pit);
    const spin = new THREE.Group(); spin.position.y = .08;
    for (let i = 0; i < 9; i++) { const b = mesh(bg, M.soft); b.rotation.set(-Math.PI / 2 + .3, 0, 0); const h = new THREE.Group(); h.rotation.y = i / 9 * Math.PI * 2; h.add(b); spin.add(h); }
    spin.add(mesh(new THREE.CylinderGeometry(.48, .5, .16, 32), M.soft)); spin.add(mesh(new THREE.CylinderGeometry(.12, .12, .02, 20), M.steel, 0, .09, 0)); f.add(spin); fans.push(spin);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const s = mesh(new THREE.CylinderGeometry(.13, .13, .12, 6), M.steel, x * 1.02, .06, y * 1.12); f.add(s); }
    g.add(f);
  }
  // red and black fan wires, to the pins
  for (const [m, d] of [[M.copper, 0], [M.soft, .13]]) for (const z of [-2.1, .3]) {
    const c = new THREE.CatmullRomCurve3([V(1.55, 1.3, z), V(2, 1.75 + d, z - .3), V(2.3 + d, 1.75, -1.3 + d), V(2.42 + d * .5, 1, -2.9 + d * 2)]); g.add(mesh(new THREE.TubeGeometry(c, 30, .045, 8), m));
  }
  g.userData.fans = fans; return g;
}

// ------------------------------------------------ the stand
function stand(M) {                                   // one simple flat base with round corners
  const g = new THREE.Group(), w = 7.4, z0 = -7, z1 = 5.6, r = 1.1, s = new THREE.Shape(), a = w / 2;
  s.moveTo(-a + r, -z1); s.lineTo(a - r, -z1); s.absarc(a - r, -z1 + r, r, -Math.PI / 2, 0); s.lineTo(a, -z0 - r); s.absarc(a - r, -z0 - r, r, 0, Math.PI / 2); s.lineTo(-a + r, -z0); s.absarc(-a + r, -z0 - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -z1 + r); s.absarc(-a + r, -z1 + r, r, Math.PI, Math.PI * 1.5);
  const plate = mesh(new THREE.ExtrudeGeometry(s, { depth: .75, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 3, curveSegments: 16 }), M.dark, 0, .1, 0); plate.rotation.x = -Math.PI / 2; g.add(plate);
  for (const x of [-2.45, 2.45]) for (const z of [-2.9, 2.9]) g.add(mesh(new THREE.CylinderGeometry(.24, .28, .95, 24), M.dark, x, 1.4, z));      // four small posts carry the board
  g.add(box(2.2, 1, 1.9, M.dark, 0, 1.35, -5, .15));  // the arm starts here
  return g;
}

function knob(M, r = .82, h = .42) {                  // red screw head with a rough edge
  const s = new THREE.Shape(), N = 30; for (let i = 0; i <= N * 2; i++) { const a = i / N * Math.PI, q = i % 2 ? r : r * .955; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); }
  const g = new THREE.Group(), m = mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 1 }), M.red); g.add(m);
  const dip = mesh(new THREE.TorusGeometry(r * .66, .035, 8, 40), M.red, 0, 0, h + .06); g.add(dip); return g;     // looks along +z
}
const bar = (len, r, t) => {                          // a flat bar with a round end, from 0 to len along +y
  const s = new THREE.Shape(); s.moveTo(-r, 0); s.absarc(0, 0, r, Math.PI, Math.PI * 2); s.lineTo(r * .86, len); s.lineTo(-r * .86, len); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, -t / 2).rotateY(Math.PI / 2);
};
export const JOINTS = [[1.9, -5], [3.75, -5.35], [5.6, -5.5], [7.45, -5.3], [9.3, -4.85], [11.1, -4.1], [12.6, -3]];
function arm(M) {
  const g = new THREE.Group();
  JOINTS.forEach(([y, z], i) => {
    const next = JOINTS[i + 1];
    if (next) {
      const l = new THREE.Group(), len = Math.hypot(next[0] - y, next[1] - z); l.position.set(0, y, z); l.rotation.x = Math.atan2(next[1] - z, next[0] - y);
      for (const x of [-.6, .6]) l.add(mesh(bar(len * .56, .74, .3), M.dark, x, 0, 0));                            // the fork below
      const t = mesh(bar(len * .56, .74, .6), M.dark, 0, len, 0); t.rotation.x = Math.PI; l.add(t);                      // the tongue above
      l.add(box(1.5, len * .2, 1.24, M.dark, 0, len * .5, 0, .08)); g.add(l);
    }
    if (i === JOINTS.length - 1) return;
    const side = i % 2 ? 1 : -1, k = knob(M, i % 2 ? .78 : .86); k.position.set(side * .82, y, z); k.rotation.y = side * Math.PI / 2; g.add(k);
    const n = knob(M, .56, .22); n.position.set(-side * .82, y, z); n.rotation.y = -side * Math.PI / 2; g.add(n);
    const rod = mesh(new THREE.CylinderGeometry(.2, .2, 1.7, 16), M.red, 0, y, z); rod.rotation.z = Math.PI / 2; g.add(rod);
  });
  return g;
}

// ------------------------------------------------ the camera
export const EYE = { y: 14.4, z: -.1, tilt: .1 };
function camera(M) {
  const g = new THREE.Group(), W = 3.5;
  const round = (w, r) => { const s = new THREE.Shape(), a = w / 2; s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.absarc(a - r, -a + r, r, -Math.PI / 2, 0); s.lineTo(a, a - r); s.absarc(a - r, a - r, r, 0, Math.PI / 2); s.lineTo(-a + r, a); s.absarc(-a + r, a - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -a + r); s.absarc(-a + r, -a + r, r, Math.PI, Math.PI * 1.5); return s; };
  const body = mesh(new THREE.ExtrudeGeometry(round(W, .42), { depth: 1.25, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 10 }), M.dark, 0, 0, -1.25); g.add(body);
  // the back gets smaller, with flat cut sides
  const p = [], q = W / 2, r = 1.02, a = (x, y, z) => p.push(x, y, z), F = [[-q, -q + .4], [-q, q - .4], [-q + .4, q], [q - .4, q], [q, q - .4], [q, -q + .4], [q - .4, -q], [-q + .4, -q]], B = F.map(([x, y]) => [x * r / q, y * r / q + .15]);
  F.forEach((f, i) => { const n = (i + 1) % 8, h = F[n], c = B[i], d = B[n]; a(...f, 0); a(...c, -1.35); a(...h, 0); a(...h, 0); a(...c, -1.35); a(...d, -1.35); a(...c, -1.35); a(0, .15, -1.35); a(...d, -1.35); });
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const uv = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i] + p[i + 2] * .7, p[i + 1] + p[i + 2] * .7); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.computeVertexNormals();
  const dm = M.dark.clone(); dm.side = THREE.DoubleSide; g.add(mesh(bg, dm, 0, 0, -1.25));
  for (const x of [-.55, .55]) { const v = box(.14, .1, 1, M.soft, x, 1.5, -1.95); v.rotation.x = -.4; g.add(v); }
  // red front with a round, deep opening
  const s = round(W + .12, .5); s.holes.push(new THREE.Path().absarc(0, 0, .98, 0, Math.PI * 2, true));
  g.add(mesh(new THREE.ExtrudeGeometry(s, { depth: .55, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 4, curveSegments: 40 }), M.red, 0, 0, .06));
  const rm = M.red.clone(); rm.side = THREE.DoubleSide; const cone = mesh(new THREE.CylinderGeometry(.98, .52, .62, 56, 1, true), rm, 0, 0, .36); cone.rotation.x = Math.PI / 2; g.add(cone);
  const ring = mesh(new THREE.CylinderGeometry(.52, .52, .12, 40), M.soft, 0, 0, .04); ring.rotation.x = Math.PI / 2; g.add(ring);
  const barrel = mesh(new THREE.CylinderGeometry(.34, .36, .22, 32), M.black, 0, 0, .16); barrel.rotation.x = Math.PI / 2; g.add(barrel);
  const lens = mesh(new THREE.SphereGeometry(.24, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x0a0f2a, roughness: .04, metalness: .3, clearcoat: 1, iridescence: .8 }), 0, 0, .24); lens.rotation.x = Math.PI / 2; lens.scale.y = .5; g.add(lens);
  // the neck goes up from the arm's last red screw, so the camera sits above the arm
  for (const x of [-.52, .52]) { const n = mesh(bar(1.9, .74, .3), M.dark, x, -2.08, -2.706); n.rotation.x = .64; g.add(n); }
  return g;
}

function ribbon(M, cam) {                             // the white flat cable, 1.6 cm wide
  const pts = [[0, EYE.y - 1.7, -1.1], [0, EYE.y - 2.4, -.4], [-.15, EYE.y - 3.3, .9], [-.32, 8, 1.75], [-.5, 5.9, 2.3], [-.95, 5.25, 2.4], [-1.35, 4.75, 1.95], [-1.6, 4.2, 1.52], [-1.65, 3.6, 1.4], [-1.65, 2.95, 1.4], [-1.65, 2.42, 1.4]].map((p) => V(...p));
  const c = new THREE.CatmullRomCurve3(pts), N = 90, pos = [], uv = [], ix = [], t = V(0, 0, 0), side = V(0, 0, 0);
  for (let i = 0; i <= N; i++) {
    const f = i / N, p = c.getPointAt(f), turn = .42 * Math.sin(f * Math.PI) - .1 * f; side.set(Math.cos(turn), 0, -Math.sin(turn)); c.getTangentAt(f, t); side.addScaledVector(t, -side.dot(t)).normalize();
    for (const s of [-.8, .8]) { pos.push(p.x + side.x * s, p.y + side.y * s, p.z + side.z * s); uv.push(s > 0 ? 1 : 0, f); } if (i < N) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const lines = canvasTexture(256, 1024, (x, w, h) => { x.fillStyle = '#eef0f3'; x.fillRect(0, 0, w, h); for (let i = 0; i < 15; i++) { x.fillStyle = 'rgba(120,130,145,.35)'; x.fillRect(12 + i * 16, 0, 5, h); } x.fillStyle = '#2f6fd0'; x.fillRect(0, 0, w, 22); });
  return mesh(g, new THREE.MeshStandardMaterial({ map: lines, side: THREE.DoubleSide, roughness: .45 }));
}

function power(M, y) {
  const g = new THREE.Group(), z = -2.05; g.add(box(1.9, .62, 1.15, M.white, -4.1, y, z, .28)); g.add(box(.7, .24, .82, M.steel, -2.95, y, z, .11));
  for (let i = 0; i < 4; i++) { const r = mesh(new THREE.TorusGeometry(.27 - i * .015, .05, 8, 20), M.white, -5.15 - i * .16, y, z); r.rotation.y = Math.PI / 2; g.add(r); }
  const c = new THREE.CatmullRomCurve3([V(-4.9, y, z), V(-6.2, y - .1, z), V(-7.6, 1.2, z - .6), V(-8.2, .3, z - 2.4), V(-7, .22, -7.2), V(-3.6, .22, -9.4), V(1.5, .22, -11), V(9, .22, -14), V(19, .22, -17)]);
  g.add(mesh(new THREE.TubeGeometry(c, 90, .2, 9), M.white)); return g;
}

// ------------------------------------------------ put it together
// The whole camera, joined into a few pieces so that it stays light. It looks along +z.
export function buildRig() {
  const all = new THREE.Group(), rig = new THREE.Group();
  const M = materials(), part = {}, deck = 1.95;
  const put = (name, o, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); o.position.add(V(x, y, z)); g.add(o); part[name] = g; all.add(g); return g; };
  put('stand', stand(M)); put('arm', arm(M));
  const eye = camera(M); eye.position.set(0, EYE.y, EYE.z); eye.rotation.x = EYE.tilt; put('camera', eye);
  const top = knob(M, .9, .4); { const [y, z] = JOINTS.at(-1); top.position.set(-.82, y, z); top.rotation.y = -Math.PI / 2; const rod = mesh(new THREE.CylinderGeometry(.2, .2, 1.8, 16), M.red, 0, y, z); rod.rotation.z = Math.PI / 2; const other = knob(M, .9, .4); other.position.set(.82, y, z); other.rotation.y = Math.PI / 2; part.arm.add(top, rod, other); }
  put('under', under(M), 0, deck, 1); const b = put('board', board(M), 0, deck, 1), k = put('cooler', cooler(M), 0, deck, 1); put('ribbon', ribbon(M)); put('power', power(M, deck + .24));
  const fans = k.children[0].userData.fans, sets = new Map();
  all.updateMatrixWorld(true);
  fans.forEach((f) => { f.traverse((m) => { m.castShadow = false; }); rig.attach(f); });                 // the fans turn, so they stay by themselves
  all.traverse((m) => {
    if (!m.isMesh) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const n in g.attributes) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    g.clearGroups(); g.applyMatrix4(m.matrixWorld); if (!sets.has(m.material)) sets.set(m.material, []); sets.get(m.material).push(g);
  });
  sets.forEach((l, mat) => { const m = new THREE.Mesh(mergeGeometries(l), mat); m.castShadow = m.receiveShadow = true; rig.add(m); });
  return { rig, fans };
}
