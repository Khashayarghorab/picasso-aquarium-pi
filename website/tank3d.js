// A 3D model of Picasso's tank, made from photos. Units are centimetres.
// x: left to right, y: up, z: back (-) to front (+).
import * as THREE from './three/three.js?v=4';     // three.js 0.187, only the parts used here
import { buildRig, EYE } from './rig3d.js?v=3';

export const TANK = { w: 40, h: 25, d: 20, water: 23 };   // the width was measured, the rest is estimated
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------ small helpers
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const soft = (t) => t * t * (3 - 2 * t);
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = soft(x - X), v = soft(y - Y), w = soft(z - Z);
  let s = 0;
  for (let i = 0; i < 8; i++) {
    const a = i & 1, b = (i >> 1) & 1, c = i >> 2;
    s += hash(X + a, Y + b, Z + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  }
  return s * 2 - 1;
}
const fbm = (x, y, z) => noise(x, y, z) * .55 + noise(x * 2.1, y * 2.1, z * 2.1) * .3 + noise(x * 4.3, y * 4.3, z * 4.3) * .15;
const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const reshape = (geo, f) => {                       // move every point of a shape
  const p = geo.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo;
};

export const ground = (x, z) => 3.3 - z * .1 + noise(x * .13, 0, z * .15) * .55 + Math.max(0, x - 8) * .03 + Math.max(0, -4 - x) * .08;   // deeper towards the left glass

// ------------------------------------------------ things in the tank
function gravel(low) {
  const g = new THREE.Group(), step = low ? .5 : .36, r = step * .62;
  const base = reshape(new THREE.PlaneGeometry(39.2, 19.2, 60, 30).rotateX(-Math.PI / 2), (v) => { v.y = ground(v.x, v.z) - .12; });
  g.add(new THREE.Mesh(base, new THREE.MeshStandardMaterial({ color: 0x1b1614, roughness: 1 })));
  const spots = [];
  for (let z = -9.5; z <= 9.6; z += step) for (let x = -19.5; x <= 19.6; x += step) spots.push([x + rnd(-.13, .13), z + rnd(-.13, .13)]);
  for (const s of [9.62, -9.62]) for (let x = -19.5; x <= 19.6; x += step) for (let y = 1; y < ground(x, s); y += step) spots.push([x, s, y]);
  for (const s of [19.62, -19.62]) for (let z = -9.5; z <= 9.6; z += step) for (let y = 1; y < ground(s, z); y += step) spots.push([s, z, y]);
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 5, 3), new THREE.MeshStandardMaterial({ roughness: .92 }), spots.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, z, y], i) => {
    o.position.set(x, (y ?? ground(x, z)) + rnd(-.1, .1), z); o.scale.setScalar(rnd(.78, 1.15)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    const k = rnd(.7, 1.25); m.setColorAt(i, rnd() < .003 ? c.set(0xb99b6b) : c.setRGB(.052 * k, .04 * k, .035 * k));
  });
  m.receiveShadow = true; g.add(m); return g;
}

function pebbles() {
  const g = new THREE.Group();
  const mat = [0x2f343d, 0x262b33, 0x3a3e46, 0x2b313b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: .48, envMapIntensity: .7 }));
  [ // x, z, length, depth, turn, height above the ground
    [-17.3, 6.4, 1.9, 1.3, .3, .1], [-14.9, 4.6, 2.1, 1.3, .1, .5], [-17.6, 3.6, 1.6, 1.2, -.3, .3], [-13.1, 6.7, 2.2, 1.2, .1, .1], [-15.4, 7.9, 1.4, 1.1, .6, .2],
    [-10.7, 8.2, 2, 1.1, -.3, 0], [-16, 6, 1.6, 1.2, 1, 1], [-17.8, 8.5, 1.5, .9, .2, 0], [-13.4, 8.9, 2, .7, 0, 0],
    [-4.2, 3.2, 1.8, 1.1, .2, .1], [-5.7, 5.9, 1.4, 1.1, .7, 0], [-1.6, 6.1, 2.1, 1.3, .1, 0], [-.3, 4, 1.3, 1, .4, 0],
    [4.4, 5.4, 1.4, 1, .5, .1], [5.2, 6.9, 1.5, .9, .1, 0], [5.4, 8.7, 2, 1, -.1, 0], [7.8, 7.8, 1.5, 1, .4, 0], [12, 8.9, 2.1, .8, .1, 0], [15.3, 8.9, 1.7, .8, -.1, 0], [18, 8.6, 1.5, .9, .2, 0],
  ].forEach(([x, z, a, b, turn, up], i) => {
    const s = reshape(new THREE.SphereGeometry(1, 28, 18), (v) => { v.multiplyScalar(1 + noise(v.x + i * 5, v.y, v.z) * .13); v.set(v.x * a, v.y * .72, v.z * b); });
    const m = new THREE.Mesh(s, mat[i % 4]); m.position.set(x, ground(x, z) + .3 + up, z); m.rotation.set(rnd(-.15, .15), turn, rnd(-.12, .12));
    m.castShadow = m.receiveShadow = true; g.add(m);
  });
  return g;
}

function cones() {                                   // the two little alder cones
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x2b1c13, roughness: .95 }), leaf = new THREE.ConeGeometry(.24, .5, 4);
  [[-11.2, 3.4, .5], [-2.2, 4.2, 1]].forEach(([x, z, turn]) => {
    const c = new THREE.Group();
    for (let i = 0; i < 90; i++) {
      const t = i / 89, y = (t - .5) * 2.4, r = .85 * Math.sqrt(1 - (y / 1.35) ** 2), a = i * 2.4, m = new THREE.Mesh(leaf, mat);
      m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.quaternion.setFromUnitVectors(V(0, 1, 0), V(Math.cos(a), .5, Math.sin(a)).normalize()); c.add(m);
    }
    c.position.set(x, ground(x, z) + .9, z); c.rotation.set(0, turn, 1.35); g.add(c);
  });
  return g;
}

function driftwood() {
  const bark = canvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = '#4c3022'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      c.strokeStyle = ['#22130c', '#6d4833', '#8c6350', '#38211a', '#63392e'][i % 5]; c.globalAlpha = rnd(.15, .6); c.lineWidth = rnd(.6, 3);
      const y = rnd(0, h), x = rnd(-60, w); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 40, y + rnd(-5, 5), x + 80, y + rnd(-5, 5), x + rnd(90, 220), y + rnd(-4, 4)); c.stroke();
    }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: bark, roughness: .85, side: THREE.DoubleSide }), g = new THREE.Group();
  const branch = (pts, r0, r1, n) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), S = 70, R = 18, geo = new THREE.TubeGeometry(curve, S, 1, R), p = geo.attributes.position, c = V(0, 0, 0), v = V(0, 0, 0);
    for (let i = 0; i <= S; i++) {
      curve.getPointAt(i / S, c);
      for (let j = 0; j <= R; j++) {
        const k = i * (R + 1) + j, a = (j % R) / R * Math.PI * 2; v.fromBufferAttribute(p, k).sub(c);
        v.multiplyScalar((r0 + (r1 - r0) * (i / S)) * (1 + .3 * noise(Math.cos(a) * 1.6 + n, Math.sin(a) * 1.6, i * .06) + .2 * noise(Math.cos(a) * 3.4 + n, Math.sin(a) * 3.4, i * .09)));
        p.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
      }
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData.place = 'wood'; g.add(m);
    for (const [t, r] of [[1, r1], [0, r0]]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r * .97, 14, 10), mat); e.scale.setScalar(1); e.position.copy(curve.getPointAt(t)); g.add(e); }
  };
  branch([[-10.6, 3.2, 1.4], [-10.5, 5.2, .9], [-9.6, 7.1, .2], [-7.6, 7.7, 0], [-5.4, 7, .4], [-3.2, 5.4, 1], [-1.4, 4.1, 1.7]], 1.25, .62, 0);
  branch([[-9.9, 6.4, .4], [-8.6, 8, -.2], [-7.4, 8.3, -.4]], .8, .35, 9);
  branch([[-10.4, 3.9, 1.3], [-12.5, 3.9, 1.8], [-14.6, 3.7, 1.7]], .75, .4, 20);
  g.position.set(-4.2, .33, -3.4); g.rotation.z = -.08;                     // back left corner, leaning against the rock
  return g;
}

function slate(load) {
  const t = load('photos/stone-grey.jpg'), mat = new THREE.MeshStandardMaterial({ map: t, color: 0xcfd6d8, roughness: .8, flatShading: true });
  const geo = reshape(new THREE.IcosahedronGeometry(1, 5), (v) => {
    const k = 1 + .2 * noise(v.x * 1.5 + 3, v.y * 1.5, v.z * 1.5) + .05 * noise(v.x * 6, v.y * 6, v.z * 6), m = Math.max(Math.abs(v.x), Math.abs(v.y) * 1.05, Math.abs(v.z));
    v.multiplyScalar(k * (.55 + .45 / m)).multiply(V(3.7, 3.1, 2.6)); v.x += v.y * .15;
  });
  const m = new THREE.Mesh(geo, mat); m.position.set(-14.6, ground(-15, -6) + 1.4, -6.3); m.rotation.y = .35; m.userData.place = 'stone'; m.castShadow = m.receiveShadow = true;
  return m;
}

// The cave: a hollow, lumpy stone hill with a hole in the front, one on the right and one on the left.
const CAVE = V(9.5, 3.2, 2.2);
function cavePoint(d, out) {                         // d = a direction -> a point on the stone
  const ridge = Math.abs(noise(d.x * 5 + 2, d.y * 1.6, d.z * 5));
  const k = 1 + .2 * fbm(d.x * 1.8 + 4, d.y * 1.8, d.z * 1.8) + .12 * (.5 - ridge) + .045 * noise(d.x * 9, d.y * 9, d.z * 9) + .012 * noise(d.x * 26, d.y * 26, d.z * 26);
  const thin = 1.12 - .42 * Math.max(0, d.y);
  return out.set(d.x * 6.3 * thin * k + d.y * .5, d.y * 9.6 * k, d.z * 5 * thin * k - d.y * .9);
}
const HOLES = [{ c: [-.9, 3.4], r: [2.5, 2.6], at: (v) => (v.z > 0 ? [v.x, v.y] : null) }, { c: [-.4, 2.9], r: [1.5, 2.3], at: (v) => (v.x > 0 ? [v.z, v.y] : null) }, { c: [-.1, 2.9], r: [2, 2.7], at: (v) => (v.x < 0 ? [v.z, v.y] : null) }];
const inHole = (v, grow = 1) => HOLES.some((h) => { const q = h.at(v); return q && ((q[0] - h.c[0]) / h.r[0]) ** 2 + ((q[1] - h.c[1]) / h.r[1]) ** 2 < grow; });
function cave(load) {
  const g = new THREE.Group(), t = load('photos/stone-cave.jpg'); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(5, 3);
  const shell = (scale, U, W, closed) => {
    const geo = new THREE.SphereGeometry(1, U, W, 0, Math.PI * 2, 0, Math.PI * .56), p = geo.attributes.position, col = [], v = V(0, 0, 0), d = V(0, 0, 0), keep = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).normalize(); cavePoint(d, v).multiplyScalar(scale); p.setXYZ(i, v.x, v.y, v.z);
      const moss = Math.max(0, Math.min(1, (d.y - .45) * 1.6 + fbm(d.x * 4, d.y * 4, d.z * 4) * .9)), rust = Math.max(0, noise(d.x * 5 + 9, d.y * 5, d.z * 5) - .45);
      c.setRGB(1, .97, .86).lerp(new THREE.Color(.6, .68, .16), moss * .75).lerp(new THREE.Color(.85, .5, .25), rust); col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const ix = geo.index.array, a = V(0, 0, 0);
    for (let i = 0; i < ix.length; i += 3) {
      v.set(0, 0, 0); for (let j = 0; j < 3; j++) v.add(a.fromBufferAttribute(p, ix[i + j])); v.divideScalar(3 * scale);
      if (closed || !inHole(v, .9)) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    }
    geo.setIndex(keep); geo.computeVertexNormals(); return geo;
  };
  const stone = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2, vertexColors: true, roughness: .95, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const out = new THREE.Mesh(shell(1, 220, 120), stone); out.castShadow = out.receiveShadow = true; g.add(out);
  g.add(new THREE.Mesh(shell(.86, 90, 50), new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1, side: THREE.DoubleSide })));
  const simple = new THREE.Mesh(shell(1, 54, 30)); simple.visible = false; simple.userData.place = 'cave'; g.add(simple);     // only for finding the snail
    // a thick stone edge around each hole
  const find = (h, a, b, grow) => {                  // walk to the stone surface at this place of the hole's edge
    const u = h.c[0] + Math.cos(a) * h.r[0] * grow, y = Math.max(-.6, h.c[1] + Math.sin(a) * h.r[1] * grow), v = V(0, 0, 0), d = V(0, 0, 0); let s = u / 6, q = y / 9.6;
    for (let i = 0; i < 40; i++) {
      const out = Math.sqrt(Math.max(.02, 1 - s * s - q * q)); b ? d.set(b === 2 ? -out : out, q, s) : d.set(s, q, out); cavePoint(d.normalize(), v);
      s += (u - (b ? v.z : v.x)) / 6.3 * .6; q += (y - v.y) / 9.6 * .6;
    }
    return v;
  };
  HOLES.forEach((h, b) => {
    const pts = []; for (let i = 0; i < 40; i++) pts.push(find(h, i / 40 * Math.PI * 2, b, 1.04).multiplyScalar(.965));
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .64, 14, true); geo.computeVertexNormals();
    const n = geo.attributes.normal, p = geo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const k = .24 * noise(p.getX(i) * .9 + 3, p.getY(i) * .9, p.getZ(i) * .9) + .12 * noise(p.getX(i) * 4, p.getY(i) * 4, p.getZ(i) * 4); p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); col.push(.86, .84, .72); }
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .5, uv.getY(i) * .16);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, stone); m.castShadow = true; g.add(m);
    const rough = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 44, .58, 6, true)); rough.visible = false; rough.userData.place = 'cave'; g.add(rough);     // only for finding the snail
  });
  g.position.copy(CAVE); return g;
}

// ------------------------------------------------ plants
const leafSkin = (a, b, vein) => canvasTexture(128, 256, (c, w, h) => {
  const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, a); f.addColorStop(1, b); c.fillStyle = f; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { c.globalAlpha = rnd(.04, .16); c.fillStyle = i % 2 ? '#fff6a0' : '#143000'; c.beginPath(); c.arc(rnd(0, w), rnd(0, h), rnd(1, 7), 0, 7); c.fill(); }
  c.strokeStyle = vein; c.globalAlpha = .5; c.lineWidth = 1.4;
  for (let y = 10; y < h; y += 17) for (const s of [0, w]) { c.beginPath(); c.moveTo(w / 2, y + 16); c.quadraticCurveTo(w / 2 + (s - w / 2) * .5, y + 6, s, y - 12); c.stroke(); }
  c.globalAlpha = .9; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
});
function leafShape(len, wide, bend, wave) {          // grows along +y, bends to +z
  const g = new THREE.PlaneGeometry(1, 1, 6, 16), ph = rnd(0, 9);
  return reshape(g, (v) => {
    const t = v.y + .5, w = wide * Math.sin(Math.PI * Math.pow(t, .78)) ** .8 * (1 - t * .15), x = v.x * 2, a = bend * t;
    v.set(x * w / 2, len * (Math.abs(bend) < .01 ? t : Math.sin(a) / bend), len * (Math.abs(bend) < .01 ? 0 : (1 - Math.cos(a)) / bend) + Math.abs(x) * w * .16 + Math.sin(t * 15 + ph + x) * wave * Math.abs(x));
  });
}
function plant(at, leaves, skins, sway) {
  const g = new THREE.Group(), stem = new THREE.MeshStandardMaterial({ color: 0x7c6a34, roughness: .7 }), up = V(0, 1, 0);
  leaves.forEach(([turn, lean, stemLen, len, wide, bend, skin]) => {
    const one = new THREE.Group(), out = V(Math.sin(turn), 0, Math.cos(turn)), tip = out.clone().multiplyScalar(Math.sin(lean) * stemLen).addScaledVector(up, Math.cos(lean) * stemLen);
    const c = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(tip.x * .3, tip.y * .6, tip.z * .3), tip);
    const s = new THREE.Mesh(new THREE.TubeGeometry(c, 10, .085, 6), stem); s.castShadow = true; one.add(s);
    const l = new THREE.Mesh(leafShape(len, wide, bend, .16), skins[skin]); l.castShadow = l.receiveShadow = true;
    const dir = c.getTangent(1), side = V(0, 0, 0).crossVectors(up, out).normalize(), face = V(0, 0, 0).crossVectors(side, dir).normalize();
    l.matrixAutoUpdate = false; l.matrix.makeBasis(side, dir, face).setPosition(tip); one.add(l);
    one.userData = { a: rnd(0, 6), k: rnd(.6, 1.2) }; sway.push(one); g.add(one);
  });
  g.position.copy(at); return g;
}
function roots(at, n, size) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xa89b55, roughness: .8 });
  for (let i = 0; i < n; i++) {
    const p = [V(0, 0, 0)]; let a = rnd(0, 6.3);
    for (let k = 0; k < 6; k++) { a += rnd(-1.3, 1.3); const q = p[k].clone().add(V(Math.cos(a) * size * .4, rnd(-.35, .25) * size, Math.sin(a) * size * .4)); q.x *= .9; q.z *= .9; p.push(q); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 24, .045, 4), mat));
  }
  g.position.copy(at); return g;
}

function filter() {
  const g = new THREE.Group(), black = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: .45 });
  const add = (w, h, d, x, y, z, m = black) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; b.userData.place = 'filter'; g.add(b); };
  add(9, 19, 2.6, 11.5, 13.5, -8.3);
  add(1.6, 18, 1.6, 17.4, 13, -7.4);
  add(8.6, 1.6, 1.8, 11.4, 22, -6.6, new THREE.MeshStandardMaterial({ color: 0x1c3f57, roughness: 1 }));
  add(3.4, 8.5, 3.6, 17.6, 7.6, -5.4, new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 1 }));
  return g;
}

function extras(load) {
  const g = new THREE.Group();
  // thermometer
  const th = new THREE.Group(), glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .25, roughness: .05 });
  const tube = (r, h, y, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), m); c.position.y = y; th.add(c); };
  tube(.42, 14, 0, glass); tube(.17, 13, .4, new THREE.MeshStandardMaterial({ color: 0xe0b52a, roughness: .5 })); tube(.3, 1.4, -6.1, new THREE.MeshStandardMaterial({ color: 0xc01f22, roughness: .4 }));
  th.position.set(-18.9, 16.4, 6.4); th.rotation.z = .04; g.add(th);
  // leaf hammock: suction cup on the left glass, plastic leaf
  const cup = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 14, 0, 6.3, 0, 1.5), new THREE.MeshStandardMaterial({ color: 0xe4dfc4, roughness: .5, side: THREE.DoubleSide }));
  cup.rotation.z = -Math.PI / 2; cup.scale.y = .7; cup.position.set(-19.8, 20.2, -4.5); g.add(cup);
  const bed = new THREE.Mesh(leafShape(9.5, 3.8, .25, .05), new THREE.MeshStandardMaterial({ map: leafSkin('#2f6a2c', '#2a7a34', '#8fc97a'), roughness: .55, side: THREE.DoubleSide }));
  bed.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'YXZ'); bed.position.set(-18.4, 20.6, -4.5); bed.castShadow = true; g.add(bed);
  // the big dry catappa leaf that floats
  const dry = new THREE.Mesh(leafShape(13.5, 8.6, .1, .3), new THREE.MeshStandardMaterial({ map: leafSkin('#7a4420', '#5a2f14', '#2c1507'), roughness: .8, side: THREE.DoubleSide }));
  dry.rotation.set(-Math.PI / 2, 0, -Math.PI / 2 + .12, 'YXZ'); dry.position.set(-19, 22.75, 3.2); dry.castShadow = true; g.add(dry);
  return g;
}

function box() {
  const g = new THREE.Group(), { w, h, d, water } = TANK;
  const pane = new THREE.MeshPhysicalMaterial({ color: 0xcfeaf2, transparent: true, opacity: .07, roughness: .02, side: THREE.DoubleSide, depthWrite: false });
  const p = (a, b, x, y, z, turn) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), pane); m.position.set(x, y, z); m.rotation.y = turn; m.renderOrder = 5; g.add(m); };
  p(w, h, 0, h / 2, d / 2, 0); p(w, h, 0, h / 2, -d / 2, 0); p(d, h, -w / 2, h / 2, 0, Math.PI / 2); p(d, h, w / 2, h / 2, 0, Math.PI / 2);
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)).translate(0, h / 2, 0), new THREE.LineBasicMaterial({ color: 0xa9d4e2, transparent: true, opacity: .55 })));
  const black = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: .35 });
  const bar = (a, b, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), black); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); };
  bar(w + .9, 1.7, .5, 0, .55, d / 2 + .2); bar(w + .9, 1.7, .5, 0, .55, -d / 2 - .2); bar(.5, 1.7, d + .9, -w / 2 - .2, .55, 0); bar(.5, 1.7, d + .9, w / 2 + .2, .55, 0); bar(w, .4, d, 0, 0, 0);
  bar(1, h, .8, -w / 2 + .1, h / 2, -d / 2 - .2);
  // the grey wall behind (only seen from the front)
  const wall = canvasTexture(256, 160, (c, W, H) => {
    const f = c.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#77727c'); f.addColorStop(.6, '#7d7d7f'); f.addColorStop(1, '#8a8676'); c.fillStyle = f; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W * .5, H * .85, 5, W * .5, H * .85, 90); glow.addColorStop(0, 'rgba(255,240,205,.45)'); glow.addColorStop(1, 'rgba(255,240,205,0)'); c.fillStyle = glow; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(245,240,255,.8)'; c.fillRect(0, H * .16, W, H * .07);
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: wall, roughness: 1 })); back.position.set(0, h / 2, -d / 2 - .1); back.receiveShadow = true; g.add(back);
  // water surface
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w - .2, d - .2, 60, 30).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xa9cfe6, transparent: true, opacity: .3, roughness: .06, metalness: .1, side: THREE.DoubleSide, depthWrite: false }));
  top.position.y = water; top.renderOrder = 4; g.add(top);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .6, roughness: .05 }), 130), o = new THREE.Object3D();
  for (let i = 0; i < 130; i++) { o.position.set(rnd(-7, 19), water - .1, rnd(-9, 9)); o.scale.setScalar(rnd(.4, 1.5)); o.updateMatrix(); drops.setMatrixAt(i, o.matrix); }
  g.add(drops);
  g.userData.water = top; return g;
}

// ------------------------------------------------ Picasso
function betta() {
  const fish = new THREE.Group(), waves = [];
  const scales = canvasTexture(256, 128, (c, w, h) => {
    const f = c.createLinearGradient(0, 0, w, 0); f.addColorStop(0, '#1b1236'); f.addColorStop(.22, '#2436a8'); f.addColorStop(.7, '#1f57d6'); f.addColorStop(1, '#51208a'); c.fillStyle = f; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = 40; x < w; x += 9) { c.globalAlpha = .35; c.strokeStyle = '#8fc4ff'; c.beginPath(); c.arc(x + (y / 8 % 2) * 4, y, 5, -1.3, 1.3); c.stroke(); }
  });
  const body = reshape(new THREE.SphereGeometry(1, 40, 24).rotateZ(Math.PI / 2), (v) => { const t = v.x, slim = t < 0 ? 1 - .45 * t * t : 1 - .25 * t * t; v.set(t * 2.5, v.y * .78 * slim + (t > .5 ? .05 : 0), v.z * .5 * slim); });
  const uv = body.attributes.uv, bp = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - (bp.getX(i) + 2.5) / 5, bp.getY(i) / 1.6 + .5);
  fish.add(new THREE.Mesh(body, new THREE.MeshPhysicalMaterial({ map: scales, roughness: .35, metalness: .35, iridescence: .6 })));
  for (const s of [1, -1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 10), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .1 })); e.position.set(1.85, .2, s * .33); fish.add(e);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.17, .035, 8, 20), new THREE.MeshStandardMaterial({ color: 0x9fc6ff, roughness: .3 })); ring.position.set(1.85, .2, s * .39); fish.add(ring);
  }
  const skin = canvasTexture(256, 256, (c, w, h) => {
    const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#2a48c8'); f.addColorStop(.3, '#5a1f8f'); f.addColorStop(.55, '#c81f3c'); f.addColorStop(1, '#e8344a'); c.fillStyle = f; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 7) { c.strokeStyle = x % 14 ? 'rgba(20,10,60,.5)' : 'rgba(130,160,255,.4)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  });
  const finMat = new THREE.MeshStandardMaterial({ map: skin, side: THREE.DoubleSide, roughness: .5, transparent: true, opacity: .94, emissive: 0x300812, emissiveIntensity: .5 });
  const fin = (from, a0, a1, len, root, ruffle) => {   // a fan: from = [x0,y0,x1,y1] along the body
    const g = new THREE.PlaneGeometry(1, 1, 30, 12), p = g.attributes.position, rest = [];
    for (let i = 0; i < p.count; i++) {
      const s = p.getX(i) + .5, t = .5 - p.getY(i), a = a0 + (a1 - a0) * s, L = len(s) * (1 + .07 * Math.sin(s * 40));
      p.setXYZ(i, from[0] + (from[2] - from[0]) * s + Math.cos(a) * L * t, from[1] + (from[3] - from[1]) * s + Math.sin(a) * L * t - t * t * .5, 0); rest.push(s, t);
    }
    const m = new THREE.Mesh(g, finMat); waves.push({ p, rest, ruffle, root, g, m }); fish.add(m);
  };
  fin([-2.3, .35, -2.3, -.35], 2.35, 3.95, (s) => 3.6 + Math.sin(s * Math.PI) * .7, 0, .55);
  fin([-.2, .72, -1.7, .5], 1.8, 2.5, (s) => 2.1 + s * .7, 1, .3);
  fin([.6, -.72, -2, -.4], -1.75, -2.75, (s) => 1.8 + s * 1.7, 2, .35);
  fin([1, -.65, .8, -.7], -1.75, -2.05, () => 2.4, 3, .12);
  fish.userData.move = (t, calm = 0) => waves.forEach(({ p, rest, ruffle, root, g, m }) => {      // calm: 1 = asleep, with folded fins
    m.scale.y = 1 - .38 * calm; ruffle *= 1 - .85 * calm;
    for (let i = 0; i < p.count; i++) { const s = rest[i * 2], k = rest[i * 2 + 1]; p.setZ(i, k * ruffle * (Math.sin(t * 3.2 - k * 2.6 + root) * .8 + Math.sin(s * 26 + t * 1.7) * .45 * k)); }
    p.needsUpdate = true; g.computeVertexNormals();
  });
  fish.traverse((m) => { m.castShadow = true; }); fish.scale.setScalar(.82); return fish;
}

// ------------------------------------------------ things to click
// Change the words, the names of friends and the temperature here. tag: the short name beside the mouse, when it is not the same as the name.
export const THINGS = {
  plants: { name: 'Live plants', from: 'A gift from Sara', text: 'More leaves for Picasso to lie on.' },
  cave: { name: 'The cave', from: 'A gift from someone kind', text: 'Picasso’s place to hide.' },
  stand: { name: 'The camera stand', from: 'A gift from Luna', text: 'It holds the camera still, all day.' },
  water: { tag: 'Thermometer', name: '76 °F (24 °C)', text: 'The water is just right for a betta.' },
  fish: { name: 'Picasso', text: 'A betta fish, about 2 years old. He is shy, so he swims away from you.' },
  snail: { name: 'The snail', text: 'Picasso’s slow neighbour.' },
  small: { name: 'The small plants', text: 'They grow behind the grey stone.' },
  stone: { name: 'The grey stone', text: 'It comes from Lake Louise.' },
  wood: { name: 'The driftwood', text: 'A piece of real wood, on the left side of the tank.' },
  pebbles: { name: 'The dark stones', text: 'Smooth stones, so they do not hurt his long fins.' },
  cones: { name: 'The little cones', text: 'Two small tree cones. They lie on the ground, like in nature.' },
  dry: { name: 'The betta leaf', text: 'A dried Indian almond leaf, a special leaf for bettas. It floats on the water and gives Picasso some shade.' },
  bed: { name: 'The leaf bed', text: 'A place to rest, close to the top. Bettas like that.' },
  filter: { name: 'The filter', text: 'It keeps the water clean.' },
  gravel: { name: 'The ground', text: 'Small dark grains. The snail likes to crawl here.' },
  glass: { name: 'The tank', text: '5 gallons, and 40 cm wide.' },
  camera: { name: 'The camera', text: 'It films Picasso live, all day.' },
  pi: { name: 'The Raspberry Pi', text: 'A small computer. It sends the live video, and looks for Picasso and the snail.' },
};
const LOOK = `.pin3d,.pin3d:hover,.pin3d:active,.pin3d:focus{position:absolute;left:0;top:0;width:44px;height:44px;min-height:0;margin:-22px 0 0 -22px;padding:0;border:0!important;border-radius:50%;background:none!important;box-shadow:none!important;opacity:0;pointer-events:none}.pin3d:focus-visible{opacity:1;outline:3px solid #fff;outline-offset:-6px}
.card3d,.tag3d{position:absolute;left:0;top:0;width:max-content;background:#fff;color:#0a2b33;pointer-events:none}.card3d{max-width:min(250px,80%);padding:12px 16px 13px;border-radius:14px;font-size:15px;line-height:1.4;box-shadow:0 8px 26px #0007}.card3d b{display:block;font-size:17px;line-height:1.25}.card3d i{display:block;font-style:normal;font-weight:600;color:#0b6f63}.card3d:empty,.tag3d:empty{display:none}
.tag3d{padding:5px 11px 6px;border-radius:9px;font-size:14px;font-weight:600;line-height:1.3;box-shadow:0 3px 12px #0006}
.zzz3d{position:absolute;left:0;top:0;pointer-events:none}.zzz3d[hidden]{display:none}.zzz3d i{position:absolute;left:0;bottom:0;font:italic 700 15px/1 Georgia,serif;color:#fff;text-shadow:0 1px 5px #04161f,0 0 2px #04161f;opacity:0;animation:zzz3d 4.5s linear infinite}.zzz3d i:nth-child(2){animation-delay:1.5s}.zzz3d i:nth-child(3){animation-delay:3s}
@keyframes zzz3d{0%{transform:translate(0,0) scale(.7);opacity:0}15%{opacity:1}70%{opacity:.9}100%{transform:translate(24px,-46px) scale(1.7);opacity:0}}
@media(prefers-reduced-motion:reduce){.zzz3d i{animation:none;opacity:1}.zzz3d i:nth-child(2){transform:translate(11px,-13px) scale(1.25)}.zzz3d i:nth-child(3){transform:translate(25px,-29px) scale(1.5)}}
.say3d{position:absolute;left:0;top:0;width:max-content;max-width:min(230px,70%);padding:8px 14px 9px;border-radius:16px 16px 16px 4px;background:#fff;color:#0a2b33;font-size:15px;font-weight:600;line-height:1.35;box-shadow:0 4px 16px #0006;pointer-events:none}.say3d:empty{visibility:hidden}
button.feed3d{position:absolute;left:14px;bottom:14px;z-index:2;min-height:44px;margin:0;padding:0 18px;border:0;border-radius:22px;background:#b8f3cc;color:#06272d;font:inherit;font-size:15px;font-weight:700;line-height:1.2;cursor:pointer;pointer-events:auto;box-shadow:0 2px 10px #0005;transition:background .15s}button.feed3d:hover{background:#d3fae0}button.feed3d:disabled{background:#0b2c38f2;color:#fff;cursor:default;opacity:1;filter:none}button.feed3d:focus-visible{outline:3px solid #fff;outline-offset:2px}
.spots3d{position:absolute;inset:0;overflow:hidden;pointer-events:none}`;
// things: { name: { at: () => where its card points to, parts: [what you can click], moves: true, shown: () => true } }
function clickable(canvas, cam, things) {
  if (!document.getElementById('look3d')) { const s = document.createElement('style'); s.id = 'look3d'; s.textContent = LOOK; document.head.append(s); }
  const el = (tag, c) => { const e = document.createElement(tag); e.className = c; return e; }, layer = el('div', 'spots3d'), card = el('div', 'card3d'), tag = el('div', 'tag3d'), zzz = el('div', 'zzz3d'), bubble = el('div', 'say3d'), dish = el('button', 'feed3d'), pin = el('button', 'pin3d');
  const names = Object.keys(things), ray = new THREE.Raycaster(), v = V(0, 0, 0), m = new THREE.Vector2(), mouse = { on: false, x: 0, y: 0, until: 0 }, here = V(0, 0, 0); let open = '', over = '', sel = 0;
  card.setAttribute('aria-live', 'polite'); pin.type = 'button'; pin.setAttribute('aria-label', 'Things in the tank. Use the left and right arrow keys.'); zzz.innerHTML = '<i>z</i><i>z</i><i>z</i>'; zzz.hidden = true; zzz.setAttribute('aria-hidden', 'true'); dish.type = 'button'; dish.textContent = 'Feed Picasso'; bubble.setAttribute('role', 'status'); layer.append(zzz, pin, tag, bubble, card, dish); canvas.after(layer);
  const parts = [];
  for (const n of names) {                            // each thing gets its own colours, so that it can light up alone
    const t = things[n], own = new Map(); t.skins = [];
    t.parts.forEach((p) => p.traverse((o) => {
      if (!o.isMesh) return; o.userData.thing = n; parts.push(o); if (!o.visible || !o.material.emissive) return;
      if (!own.has(o.material)) { const c = o.material.clone(); own.set(o.material, c); t.skins.push([c, c.emissive.clone()]); } o.material = own.get(o.material);
    }));
  }
  const light = (n, on) => { if (n) things[n].skins.forEach(([c, e]) => { c.emissive.copy(e); if (on) { const k = .075 / (c.emissiveIntensity || 1); c.emissive.r += k * .8; c.emissive.g += k; c.emissive.b += k * .95; } }); };
  const show = (n, p) => {
    open = n === open ? '' : n; card.textContent = ''; if (!open) return;
    const t = THINGS[n]; here.copy(!things[n].moves && p || things[n].at()); sel = names.indexOf(n);
    [['b', t.name], ['i', t.from], ['span', t.text]].forEach(([k, x]) => { if (x) { const e = document.createElement(k); e.textContent = x; card.append(e); } });
  };
  const hover = (n) => { if (n !== over) { light(over, false); over = n; light(over, true); canvas.style.cursor = n ? 'pointer' : ''; } tag.textContent = n && n !== open ? THINGS[n].tag || THINGS[n].name : ''; };
  const aim = (x, y) => { const w = canvas.clientWidth, h = canvas.clientHeight; m.set(x / w * 2 - 1, 1 - y / h * 2); ray.setFromCamera(m, cam); };
  const hit = (x, y) => { aim(x, y); return ray.intersectObjects(parts.filter((b) => things[b.userData.thing].shown?.() !== false), false)[0]; };
  const place = (e) => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; };
  let down = null, next = 0;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY, e.timeStamp]; place(e); if (e.pointerType !== 'mouse') { mouse.on = true; mouse.until = performance.now() + 500; } hover(''); });
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7 && e.timeStamp - down[2] < 600) { place(e); const h = hit(mouse.x, mouse.y), n = h ? h.object.userData.thing : ''; if (n || open) show(n || open, h?.point); }
    down = null;
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; if (e.buttons) { mouse.on = false; hover(''); return; } place(e); mouse.on = true; mouse.until = 0; next = Math.min(next, performance.now()); });
  canvas.addEventListener('pointerleave', () => { mouse.on = false; hover(''); });
  pin.addEventListener('click', () => show(names[sel]));
  pin.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); do sel = (sel + d + names.length) % names.length; while (things[names[sel]].shown?.() === false); open = ''; show(names[sel]); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) show(open); });
  const frame = () => {                               // every frame: keep the card beside its thing, and the name beside the mouse
    const w = canvas.clientWidth, h = canvas.clientHeight, now = performance.now();
    if (mouse.on && mouse.until && now > mouse.until) mouse.on = false;
    if (mouse.on && !mouse.until && now > next) { next = now + 80; const o = hit(mouse.x, mouse.y); hover(o ? o.object.userData.thing : ''); }
    if (over) { const tw = tag.offsetWidth, x = Math.max(6, Math.min(w - tw - 6, mouse.x - tw / 2)), y = mouse.y - 42; tag.style.transform = `translate(${x}px,${y > 4 ? y : mouse.y + 26}px)`; }
    const nap = things.fish.asleep(); if (zzz.hidden === nap) zzz.hidden = !nap;
    if (nap) { v.copy(things.fish.at()).project(cam); zzz.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * h}px)`; }
    if (quiet && now > quiet) { quiet = 0; bubble.textContent = ''; }
    if (quiet) { v.copy(things.fish.at()).project(cam); const bw = bubble.offsetWidth, bh = bubble.offsetHeight; bubble.style.transform = `translate(${Math.max(8, Math.min(w - bw - 8, (v.x + 1) / 2 * w + 10))}px,${Math.max(8, (1 - v.y) / 2 * h - bh - 14)}px)`; }
    if (!open) return;
    if (things[open].moves) here.copy(things[open].at());
    v.copy(here).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, ok = v.z < 1 && x > 0 && x < w && y > 0 && y < h && things[open].shown?.() !== false;
    pin.style.transform = `translate(${x}px,${y}px)`;
    const cw = card.offsetWidth, ch = card.offsetHeight, cx = Math.max(8, Math.min(w - cw - 8, x - cw / 2)), top = y - ch - 22; card.style.transform = `translate(${cx}px,${top > 8 ? top : Math.min(h - ch - 8, y + 22)}px)`; card.style.visibility = ok ? '' : 'hidden';
  };
  let quiet = 0;                                      // when Picasso stops talking
  frame.say = (text, seconds = 3) => { if (open === 'fish') show(open); bubble.textContent = text; quiet = performance.now() + seconds * 1000; };
  frame.dish = dish;
  // How far a point is from the mouse, in centimetres. Nothing under the mouse: very far.
  frame.near = (p) => { if (!mouse.on) return 999; aim(mouse.x, mouse.y); return ray.ray.distanceToPoint(p); };
  return frame;
}

// ------------------------------------------------ the snail and its (example) path
function snailBody() {
  const g = new THREE.Group(), shell = canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#5a3f1c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { c.strokeStyle = i % 2 ? '#2a1a0b' : '#a07a35'; c.lineWidth = rnd(1, 4); c.beginPath(); c.moveTo(i * 5, 0); c.lineTo(i * 5 + rnd(-6, 6), h); c.stroke(); }
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(.85, 26, 18), new THREE.MeshStandardMaterial({ map: shell, roughness: .35 })); m.scale.set(1.1, .82, .95); m.position.y = .68; g.add(m);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 12), m.material); tip.position.set(-.62, 1.02, .2); g.add(tip);
  const pale = new THREE.MeshStandardMaterial({ color: 0xb9b19a, roughness: .5 }), foot = new THREE.Mesh(new THREE.SphereGeometry(.8, 24, 12), pale); foot.scale.set(1.25, .16, .75); foot.position.y = .12; g.add(foot);
  for (const s of [1, -1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(.025, .05, .55, 6), pale); h.position.set(1.05, .22, s * .22); h.rotation.set(s * .4, 0, -1.2); g.add(h); }
  g.traverse((o) => { o.castShadow = true; }); return g;
}
export const PLACES = {                              // where the snail is: how to say it, colour of its path
  front: ['on the front glass', 0x5fe0b0], back: ['on the back glass', 0x9a8cff], ground: ['on the ground', 0xffc46b], cave: ['on the cave', 0xff8a5c],
  stone: ['on the grey stone', 0xd5dde0], wood: ['on the driftwood', 0xe39a6f], filter: ['by the filter', 0x6fb6e8], side: ['on the side glass', 0xf08cc0], gap: ['on its way to the next place', 0x9fb4b8],
};
// Where the real camera stands, found by matching this model with the live picture (640 x 480).
export const CAMERA = { at: [10.92, 13.69, 61.90], turn: -0.1906, tilt: -0.0271, roll: 0, focal: 1108 };
// The model was corrected by eye, so it is not exactly like the picture. Same place in both: x, y in the picture, and how far away it is in the model.
const MATCH = [[527, 240, 2, -35], [528, 357, -43, -4], [494, 357, -46, -4], [566, 357, -44, -4], [528, 322, -43, -7], [528, 392, -43, 0], [462, 300, -64, 18], [447, 395, -85, 3], [598, 300, 25, 11], [630, 385, 23, 10], [515, 415, 17, 20], [273, 368, -12, 2], [172, 320, -14, -46], [125, 355, -17, 5], [248, 392, 34, -4], [250, 417, 35, -3], [190, 407, 23, 5], [415, 425, -5, 10], [330, 356, 4, -6], [85, 345, 1, -6], [63, 66, 23, -18], [440, 90, -7, 23], [145, 310, -8, -42], [170, 150, -33, -37], [560, 60, 124, -6]];
function toModel(x, y) {
  let W = 0, dx = 0, dy = 0;
  for (const [u, v, a, b] of MATCH) { const w = 1 / ((x - u) ** 2 + (y - v) ** 2 + 60) ** 1.4; W += w; dx += a * w; dy += b * w; }
  return [x + dx / W, y + dy / W];
}
function eye() {
  const { turn, tilt, roll } = CAMERA, f = V(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), -Math.cos(turn) * Math.cos(tilt)), r = V(0, 0, 0).crossVectors(f, V(0, 1, 0)).normalize(), u = V(0, 0, 0).crossVectors(r, f);
  return { o: V(...CAMERA.at), f, r: r.clone().multiplyScalar(Math.cos(roll)).addScaledVector(u, Math.sin(roll)), u: u.clone().multiplyScalar(Math.cos(roll)).addScaledVector(r, -Math.sin(roll)) };
}
const scene3 = (l) => l.forEach((m) => m.updateWorldMatrix(true, false));
function boxes(meshes) {
  const T = [], O = [], a = V(0, 0, 0), M = new THREE.Matrix4(), I = new THREE.Matrix4();
  for (const m of meshes) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, count = idx ? idx.count : pos.count, side = m.material.side;
    for (let c = 0; c < (m.isInstancedMesh ? m.count : 1); c++) {
      M.copy(m.matrixWorld); if (m.isInstancedMesh) { m.getMatrixAt(c, I); M.multiply(I); }
      const turn = M.determinant() < 0 ? -1 : 1;
      for (let i = 0; i < count; i += 3) { for (let k = 0; k < 3; k++) { a.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(M); T.push(a.x, a.y, a.z); } O.push([m, side === 2 ? 0 : side === 1 ? -turn : turn]); }
    }
  }
  const t = new Float64Array(T), n = O.length, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[i * 3 + k] = (t[i * 9 + k] + t[i * 9 + 3 + k] + t[i * 9 + 6 + k]) / 3;
  const build = (from, to) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let q = from; q < to; q++) for (let v = 0; v < 9; v++) { const x = t[order[q] * 9 + v], k = v % 3; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
    if (to - from <= 6) return { lo, hi, from, to };
    const k = [0, 1, 2].sort((x, y) => hi[y] - lo[y] - hi[x] + lo[x])[0]; order.subarray(from, to).sort((x, y) => mid[x * 3 + k] - mid[y * 3 + k]); const half = (from + to) >> 1;
    return { lo, hi, l: build(from, half), r: build(half, to) };
  };
  const root = n ? build(0, n) : null;
  return (o, d) => {
    const O3 = [o.x, o.y, o.z], D = [d.x, d.y, d.z]; let best = Infinity, who = -1;
    const enters = (b) => { let t0 = 0, t1 = best; for (let k = 0; k < 3; k++) { const i = 1 / D[k]; let x = (b.lo[k] - 1e-6 - O3[k]) * i, y = (b.hi[k] + 1e-6 - O3[k]) * i; if (x > y) [x, y] = [y, x]; if (x > t0) t0 = x; if (y < t1) t1 = y; if (t0 > t1) return false; } return true; };
    const stack = root ? [root] : [];
    while (stack.length) {
      const b = stack.pop(); if (!enters(b)) continue; if (b.l) { stack.push(b.l, b.r); continue; }
      for (let q = b.from; q < b.to; q++) {
        const i = order[q], j = i * 9, ax = t[j], ay = t[j + 1], az = t[j + 2], ex = t[j + 3] - ax, ey = t[j + 4] - ay, ez = t[j + 5] - az, fx = t[j + 6] - ax, fy = t[j + 7] - ay, fz = t[j + 8] - az;
        const px = d.y * fz - d.z * fy, py = d.z * fx - d.x * fz, pz = d.x * fy - d.y * fx, det = ex * px + ey * py + ez * pz, side = O[i][1]; if (!det || det * side < 0) continue;
        const sx = o.x - ax, sy = o.y - ay, sz = o.z - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, w = (d.x * qx + d.y * qy + d.z * qz) / det; if (w < 0 || u + w > 1) continue;
        const h = (fx * qx + fy * qy + fz * qz) / det; if (h >= 0 && h < best) { best = h; who = i; }
      }
    }
    if (who < 0) return undefined;
    const j = who * 9, A = V(t[j], t[j + 1], t[j + 2]), n3 = V(t[j + 3], t[j + 4], t[j + 5]).sub(A).cross(V(t[j + 6], t[j + 7], t[j + 8]).sub(A)).normalize();
    return { distance: best, point: o.clone().addScaledVector(d, best), normal: n3, object: O[who][0] };
  };
}
// A point in the live picture -> the first thing behind it in the tank: {p, n, place}.
// find.top = the highest solid thing at a place on the ground, find.cave = the nearest stone of the cave.
function finder(solids) {
  scene3(solids);
  const e = eye(), ray = new THREE.Raycaster(), { w, d, water } = TANK, stone = solids.filter((m) => m.userData.place === 'cave'), low = solids.filter((m) => m.userData.place !== 'filter');
  const aim = (x, y) => e.f.clone().multiplyScalar(CAMERA.focal).addScaledVector(e.r, x - 320).addScaledVector(e.u, 240 - y).normalize();
  const all = boxes(solids), rock = boxes(stone), base = boxes(low), cast = (tree) => tree(ray.ray.origin, ray.ray.direction);
  const normal = (hit, dir) => { const n = hit.normal.clone(); return n.dot(dir) > 0 ? n.negate() : n; };
  const inside = (p) => { p.x = Math.max(-w / 2 + .3, Math.min(w / 2 - .3, p.x)); p.y = Math.max(ground(p.x, p.z) + .1, Math.min(water, p.y)); return p; };
  const outside = (hit, dir) => hit && normal(hit, dir).dot(V(hit.point.x - CAVE.x, (hit.point.y - CAVE.y) * .5, hit.point.z - CAVE.z)) > 0;      // not the inner side, seen through a hole
  const cave = (px, py, far) => {                      // look around this place of the picture for the nearest stone
    const [x, y] = toModel(px, py);
    for (let r = 0; r <= far; r += 5) for (let k = 0, N = r ? 14 : 1; k < N; k++) {
      const a = k / N * Math.PI * 2, dir = aim(x + Math.cos(a) * r, y + Math.sin(a) * r); ray.set(e.o, dir); const hit = cast(rock);
      if (outside(hit, dir) && hit.point.y > ground(hit.point.x, hit.point.z)) return { place: 'cave', p: hit.point.clone(), n: normal(hit, dir) };
    }
    return null;
  };
  const find = (px, py, front) => {
    const [x, y] = toModel(px, py), dir = aim(x, y), at = (t) => e.o.clone().addScaledVector(dir, t), t0 = (d / 2 - .1 - e.o.z) / dir.z;
    if (front) return { place: 'front', p: inside(at(t0)), n: V(0, 0, -1) };
    ray.set(e.o, dir); const hit = cast(all), walls = [[(-d / 2 + .1 - e.o.z) / dir.z, 'back', V(0, 0, 1)]];
    if (hit && hit.object.userData.place === 'cave' && !outside(hit, dir)) return cave(px, py, 90);       // in a hole: it sits on the edge
    for (const s of [-1, 1]) if (dir.x * s > 0) walls.push([(s * (w / 2 - .1) - e.o.x) / dir.x, 'side', V(-s, 0, 0)]);
    let [t, place, n] = walls.sort((a, b) => a[0] - b[0])[0];
    if (hit && hit.distance < t) { t = hit.distance; place = hit.object.userData.place; n = normal(hit, dir); }
    for (let k = Math.max(0, t0), a = at(k); k < t; k += .25, a = at(k)) if (a.y < ground(a.x, a.z)) { t = k; place = 'ground'; n = V(0, 1, 0); break; }
    const p = inside(at(t));
    if ((place === 'ground' || place === 'filter' || place === 'back') && Math.hypot((p.x - CAVE.x) / 6.6, (p.z - CAVE.z) / 5.4) < 1) return cave(px, py, 90) || { place, p, n };     // seen through a hole
    return { place, p, n };
  };
  find.cave = cave;
  find.skin = (p) => {
    const out = V(p.x - CAVE.x, 0, p.z - CAVE.z), r = out.length(); if (r < .3 || r > 6.5 || p.y > 13) return null;
    const dir = out.normalize().negate(); ray.set(p.clone().addScaledVector(dir, -12), dir); const hit = cast(rock), deep = hit ? hit.distance - 12 : 0;
    return hit && deep < -.45 && deep > -2.6 ? { p: hit.point.clone(), n: normal(hit, dir) } : null;
  };
  find.edge = (h, a) => {                              // a point on the stone edge around a hole
    const H = HOLES[h], u = H.c[0] + Math.cos(a) * H.r[0] * 1.08, y = H.c[1] + Math.sin(a) * H.r[1] * 1.08, side = h === 0 ? V(0, 0, 1) : V(h === 1 ? 1 : -1, 0, 0), dir = side.clone().negate();
    const from = V(h ? 0 : u, y, h ? u : 0).add(CAVE).addScaledVector(side, 14); from.y = Math.max(from.y, ground(h ? CAVE.x + side.x * 5 : from.x, h ? from.z : CAVE.z + 5) + .15);
    ray.set(from, dir); const hit = cast(rock); return hit ? { p: hit.point.clone(), n: normal(hit, dir) } : null;
  };
  find.top = (x, z) => { const dir = V(0, -1, 0); ray.set(V(x, 24, z), dir); const hit = cast(base), y = ground(x, z) + .1; return hit && hit.point.y > y ? { place: hit.object.userData.place, p: hit.point.clone(), n: normal(hit, dir) } : { place: 'ground', p: V(x, y, z), n: V(0, 1, 0) }; };
  return find;
}
// The real path: [seconds, x, y, 1 when it was on the front glass] -> points on the things in the tank.
function realPath(list, find) {
  const out = []; let far = 0; for (let i = 1; i < list.length; i++) far += Math.hypot(list[i][1] - list[i - 1][1], list[i][2] - list[i - 1][2]);
  const step = Math.max(4, far / 700); let on = '';
  list.forEach((b, i) => {
    const a = list[i - 1] || b, px = Math.hypot(b[1] - a[1], b[2] - a[2]), lost = b[0] - a[0] > 600 && px > 35, N = lost || !i ? 1 : Math.max(1, Math.ceil(px / step));
    for (let k = 1; k <= N; k++) {
      const f = k / N, x = a[1] + (b[1] - a[1]) * f, y = a[2] + (b[2] - a[2]) * f; let q = find(x, y, f < .5 ? a[3] : b[3]);
      // It cannot step from the cave to the glass or the filter behind it: then it is still on the edge of the cave.
      // Beside the cave the picture is dark, so a snail there is on its edge and not on the filter.
      if (q.place === 'filter' || (!lost && on === 'cave' && ['back', 'side'].includes(q.place))) q = find.cave(x, y, 45) || q;
      on = q.place; out.push({ time: a[0] + (b[0] - a[0]) * f, ...q });
    }
  });
  for (let k = 0; k < 3; k++) for (let i = 1; i < out.length - 1; i++) if (out[i].place === out[i - 1].place && out[i].place === out[i + 1].place) out[i].n.add(out[i - 1].n).add(out[i + 1].n).normalize();
  return aroundHoles(crawl(out, find), find);
}

// No jumps and no flying: when two points are far apart, crawl straight from one to the next, down one thing, over the ground and up the other.
function crawl(list, find) {
  const out = [], WALL = ['back', 'front', 'side', 'filter'];
  list.forEach((b, i) => {
    const a = list[i - 1], far = a ? a.p.distanceTo(b.p) : 0;
    if (far > .9) {
      const way = [a], line = (p, q, n, place) => { const N = Math.ceil(p.distanceTo(q) / .7); for (let k = 1; k <= N; k++) way.push({ place, p: p.clone().lerp(q, k / N), n: n.clone() }); };
      if (WALL.includes(a.place) && a.place === b.place && a.n.dot(b.n) > .9) line(a.p, b.p, a.n, a.place);       // on the same glass: just straight
      else {
        const foot = (q) => V(q.p.x + q.n.x * .1, ground(q.p.x, q.p.z) + .1, q.p.z + q.n.z * .1), A = WALL.includes(a.place) ? foot(a) : a.p, B = WALL.includes(b.place) ? foot(b) : b.p;
        if (A !== a.p) line(a.p, A, a.n, 'gap');
        const N = Math.max(1, Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / .5));
        for (let k = 1; k < N; k++) { const q = find.top(A.x + (B.x - A.x) * k / N, A.z + (B.z - A.z) * k / N), l = way.at(-1); if (l.p.distanceTo(q.p) > .8) line(l.p, q.p, l.n.clone().add(q.n).normalize(), 'gap'); else way.push(q); }
        const l = way.at(-1); if (l.p.distanceTo(B) > .8) line(l.p, B, l.n, 'gap');
        if (B !== b.p) line(B, b.p, b.n, 'gap');
      }
      way.shift(); way.forEach((q, k) => out.push({ place: far > 3 ? 'gap' : b.place, p: q.p, n: q.n, time: a.time + (b.time - a.time) * (k + 1) / (way.length + 1) }));
    }
    out.push(b);
  });
  return out;
}
// Where the way would cross an open hole of the cave, go around it on the stone edge.
function aroundHoles(list, find) {
  const out = [], v = V(0, 0, 0);
  for (const q of list) {
    v.copy(q.p).sub(CAVE); let edge = null;
    if (['cave', 'gap'].includes(q.place)) HOLES.forEach((H, h) => {
      const c = H.at(v); if (!c || edge || Math.abs(h ? v.x : v.z) < 1.2 || v.length() > 9) return;
      const x = (c[0] - H.c[0]) / H.r[0], y = (c[1] - H.c[1]) / H.r[1]; if (x * x + y * y < 1) edge = [h, Math.atan2(y, x)];
    });
    const last = out.at(-1), put = (a) => { const e = find.edge(edge[0], a); if (e) out.push({ ...q, ...e, edge: [edge[0], a] }); };
    if (!edge) { out.push(q); continue; }
    if (last && last.edge && last.edge[0] === edge[0]) {
      let turn = edge[1] - last.edge[1]; turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; const N = Math.ceil(Math.abs(turn) / .18), from = last.edge[1];
      for (let k = 1; k < N; k++) put(from + turn * k / N);
    }
    put(edge[1]);
  }
  const fill = (l) => l.flatMap((b, i) => { const a = l[i - 1], N = a ? Math.ceil(a.p.distanceTo(b.p) / .8) : 1, more = []; for (let k = 1; k < N; k++) more.push({ ...b, p: a.p.clone().lerp(b.p, k / N), n: a.n.clone().lerp(b.n, k / N).normalize() }); return [...more, b]; });
  // Last check: a point that is still inside the hollow cave goes out to the stone.
  const skin = (l) => { l.forEach((q) => { if (q.place === 'cave' || q.place === 'gap') { const e = find.skin(q.p); if (e) Object.assign(q, e); } }); return l; };
  return fill(skin(fill(skin(fill(out)))));
}
const dotSize = (q, i) => (q.place !== 'gap' ? 1 : i % 3 ? 0 : .6);       // small, few dots where nobody saw it
// ------------------------------------------------ put it together
export function start(canvas, { onPlace = () => {}, still = false, night = null, tray = null } = {}) {
  const low = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), bg = new THREE.Color(0x0a1c26); scene.background = bg;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new THREE.RoomEnvironment(), .04).texture; scene.environmentIntensity = .32;
  const cam = new THREE.PerspectiveCamera(34, 1, 1, 400), ctl = new THREE.OrbitControls(cam, canvas);
  Object.assign(ctl, { enableDamping: true, dampingFactor: .07, minDistance: 14, maxDistance: 150, maxPolarAngle: Math.PI * .53, enablePan: false, enableZoom: false });
  canvas.style.touchAction = 'none';                 // a finger on the tank turns the tank, and never scrolls the page
  canvas.addEventListener('pointerdown', () => { ctl.enableZoom = true; }); canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') ctl.enableZoom = false; });
  ctl.target.set(0, 11.5, 0);

  const lamp = new THREE.SpotLight(0xfff4e2, 4200, 90, .75, .6, 1.7); lamp.position.set(9, 45, 3); lamp.target.position.set(3, 3, 0); lamp.castShadow = true;
  lamp.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .06; lamp.shadow.camera.near = 15; lamp.shadow.camera.far = 60;
  const fill = new THREE.DirectionalLight(0xbfdcff, .55); fill.position.set(-14, 18, 40); const sky = new THREE.HemisphereLight(0xcfe6ff, 0x20170f, .5); scene.add(lamp, lamp.target, fill, sky);

  const loader = new THREE.TextureLoader(), load = (f) => { const t = loader.load(new URL(f, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const table = new THREE.Mesh(new THREE.CircleGeometry(90, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a1d18, roughness: .55 })); table.position.y = -.3; table.receiveShadow = true; scene.add(table);
  scene.fog = new THREE.Fog(bg, 105, 200);

  const sway = [], tank = box();
  const mk = (a, b, v) => new THREE.MeshStandardMaterial({ map: leafSkin(a, b, v), roughness: .5, side: THREE.DoubleSide, emissive: 0x1c2a04, emissiveIntensity: .7 });
  const skins = [mk('#6fae22', '#5c9a1c', '#c8e67a'), mk('#8cc22c', '#74ab22', '#e0f08c'), mk('#cba126', '#b7a82a', '#f3e08a'), mk('#4c8a22', '#437d20', '#a8d468')];
  const big = [], small = [];
  for (let i = 0; i < 42; i++) { const hi = i < 21, a = i * 2.4 + rnd(-.3, .3); big.push([a, hi ? rnd(.05, .38) : rnd(.35, .72), hi ? rnd(10, 13.5) : rnd(5, 9.5), rnd(5, 7.4), rnd(1.7, 2.4), rnd(.5, 1.7), hi && Math.sin(a) < .3 && i % 2 === 0 ? 2 : [0, 1, 3][i % 3]]); }
  for (let i = 0; i < 13; i++) small.push([i * 2.4, rnd(.12, .62), rnd(4.5, 8), rnd(4, 6), rnd(1.3, 2), rnd(.5, 1.6), [3, 0, 1][i % 3]]);
  const bigAt = V(6.9, ground(6.5, -3.5) + .6, -3.6), smallAt = V(-14.4, ground(-15, -6) + 4.2, -6.3);
  small.forEach((s) => { if (Math.sin(s[0]) < -.2 || Math.cos(s[0]) < -.2) { s[1] *= .25; s[5] = .3; } });   // leaves near the glass stand up straight
  const G = { gravel: gravel(low), pebbles: pebbles(), cones: cones(), wood: driftwood(), slate: slate(load), cave: cave(load), filter: filter(), extras: extras(load), big: plant(bigAt, big, skins, sway), small: plant(smallAt, small, skins, sway),
    roots: roots(bigAt.clone().add(V(-2.4, .2, .6)), 34, 1.5), moss: roots(smallAt.clone().add(V(0, -.3, .4)), 12, 1.3) };
  scene.add(tank, ...Object.values(G));

  const fish = betta(); scene.add(fish);
  const swim = new THREE.CatmullRomCurve3([[-13, 15, 3], [-6, 17.5, 5], [2, 17, 6], [9, 15.5, 6.5], [5, 11.5, 7], [-1, 10, 5], [-6, 12, 6.5], [-13, 11, 6]].map((p) => V(...p)), true);

  scene.updateMatrixWorld(true);
  const solids = []; scene.traverse((m) => { if (m.userData.place) solids.push(m); });
  const find = finder(solids), snail = snailBody(), line = new THREE.Group(); snail.visible = false; scene.add(snail, line);
  const PACE = 5;                                    // centimetres a second when its path plays
  let path = [], sum = [0], at = 1, playing = 0, place = '', fresh = true;
  const ball = new THREE.SphereGeometry(.15, 10, 8), glow = new THREE.MeshBasicMaterial();
  function setPath(list) {
    path = list && list.length ? realPath(list, find) : []; line.clear();
    sum = [0]; path.forEach((q, i) => { if (i) sum.push(sum[i - 1] + Math.max(.02, q.p.distanceTo(path[i - 1].p)) * (q.place === 'gap' ? .5 : 1)); });      // where nobody saw it: twice as fast
    snail.visible = path.length > 0; at = 1; playing = 0; place = ''; fresh = true;
    if (!path.length) return onPlace(null);
    const bead = new THREE.InstancedMesh(ball, glow, path.length), o = new THREE.Object3D(), col = new THREE.Color();
    path.forEach((q, i) => { o.position.copy(q.p).addScaledVector(q.n, .1); o.scale.setScalar(dotSize(q, i)); o.updateMatrix(); bead.setMatrixAt(i, o.matrix); bead.setColorAt(i, col.setHex(PLACES[q.place][1])); });
    bead.frustumCulled = false; line.add(bead);
  }

  // Where the camera saw Picasso: counts for a 16 x 12 grid of the picture, shown as a soft cloud. Nobody knows how deep he was, so the cloud fills the water between the glass and the things behind.
  const COLS = 16, ROWS = 12, GX = 24, GY = 18, DEEP = 3, RAMP = [[43, 63, 196], [122, 63, 224], [232, 65, 92], [255, 179, 92]].map((c) => c.map((v) => (v / 255) ** 2.2));
  let cloud = null, spotsAt = [];
  function makeCloud() {
    const geo = new THREE.BufferGeometry(), dot = canvasTexture(64, 64, (c) => { const f = c.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.4, 'rgba(255,255,255,.5)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); });
    scene.updateMatrixWorld(true);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const x = (i + .2 + .6 * hash(i, j, 5)) * 640 / GX, y = (j + .2 + .6 * hash(i, j, 9)) * 480 / GY, a = find(x, y, true).p, b = (find(x, y) || find(x, y, true)).p;
      for (let k = 0; k < DEEP; k++) { const q = a.clone().lerp(b, .08 + .84 * (k + hash(i, j, k)) / DEEP); spotsAt.push(q.x, q.y, q.z); }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(spotsAt, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(GX * GY * DEEP * 4), 4));
    cloud = new THREE.Points(geo, new THREE.PointsMaterial({ size: 21, map: dot, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false })); cloud.frustumCulled = false; cloud.renderOrder = 3; scene.add(cloud);
  }
  function setGlow(cells, zone) {
    const top = Math.max(0, ...(cells || [])); if (!top) { if (cloud) cloud.visible = false; return; }
    if (!cloud) makeCloud(); cloud.visible = true;
    const v = [], col = cloud.geometry.attributes.color, pts = cloud.geometry.attributes.position; let max = 0;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const x = (i + .5) / GX * COLS - .5, y = (j + .5) / GY * ROWS - .5; let s = 0;
      for (let r = Math.max(0, Math.floor(y - 2)); r <= Math.min(ROWS - 1, y + 3); r++) for (let c = Math.max(0, Math.floor(x - 2)); c <= Math.min(COLS - 1, x + 3); c++) s += cells[r * COLS + c] * Math.exp(-((c - x) ** 2 + (r - y) ** 2) / .9);
      v.push(s); if (s > max) max = s;
    }
    v.forEach((n, m) => {
      const s = Math.sqrt(n / max), c = (m % GX + .5) / GX * COLS, r = (Math.floor(m / GX) + .5) / GY * ROWS, on = !zone || (c > zone[0] && c < zone[1] && r > zone[2] && r < zone[3]);
      const p = Math.min(s * 3, 2.999), k = p | 0, f = p - k, a = s < .08 ? 0 : Math.min(1, (s - .08) * 1.3) * .3 * (on ? 1 : .08) * (zone && on ? 1.35 : 1);
      for (let d = 0; d < DEEP; d++) { const w = m * DEEP + d; pts.setXYZ(w, spotsAt[w * 3], a ? spotsAt[w * 3 + 1] : -9999, spotsAt[w * 3 + 2]); col.setXYZW(m * DEEP + d, ...[0, 1, 2].map((q) => RAMP[k][q] + (RAMP[k + 1][q] - RAMP[k][q]) * f), a); }
    });
    col.needsUpdate = pts.needsUpdate = true;
  }

  // cameras
  const wideK = () => Math.max(.88, 1.28 / cam.aspect), VIEWS = { front: [[0, 17, 80], [0, 13, 0]], angle: [[-54, 39, 66], [2.2, 7.4, 5]], left: [[-74, 20, 9], [0, 13, 0]], right: [[72, 21, 24], [0, 13, 0]], top: [[0, 84, 22], [0, 6, -2]] };
  const real = eye(); VIEWS.camera = [CAMERA.at, real.o.clone().addScaledVector(real.f, 42).toArray()];
  // the camera that films it all: on the table, in front of the glass
  const { rig, fans } = buildRig(), RIG = V(0, -.3, 34); rig.position.copy(RIG); rig.rotation.y = Math.PI;      // exactly in the middle, straight in front, 24 cm from the glass
  scene.add(rig); let filming = false;      // filming: we look through this camera, so we do not see it
  const shape = (geo, parent, x, y, z) => { const b = new THREE.Mesh(geo); b.position.set(x, y, z); parent.add(b); return b; }, ball3 = (a, b, c) => new THREE.SphereGeometry(1, 16, 10).scale(a, b, c), spot = V(0, 0, 0), seen = () => rig.visible;
  // It never stands between the eye and the tank: then it is hidden.
  const inTheWay = () => cam.position.z > RIG.z && Math.abs(cam.position.x - RIG.x) < .6 * (cam.position.z - RIG.z);
  let asleep = false;
  const at3 = (x, y, z) => () => spot.set(x, y, z), body = (...a) => { const b = shape(...a); b.visible = false; return b; };
  const spots = clickable(canvas, cam, {
    plants: { at: () => spot.copy(bigAt).add(V(-.6, 13, 3)), parts: [G.big, G.roots] },
    cave: { at: () => spot.copy(CAVE).add(V(2.6, 5.2, 4)), parts: [G.cave] },
    stand: { at: () => rig.localToWorld(spot.set(0, 8.4, -5.3)), parts: [body(new THREE.BoxGeometry(3.6, 12.5, 4.6), rig, 0, 8, -4)], shown: seen },
    water: { at: at3(-18.9, 13.4, 6.9), parts: [body(new THREE.CylinderGeometry(1.1, 1.1, 14.6, 8), scene, -18.9, 16.4, 6.4), G.extras.children[0]] },
    fish: { moves: true, asleep: () => asleep, at: () => spot.copy(fish.position).add(V(asleep ? -1.6 : 0, asleep ? .8 : 2.4, 0)), parts: [body(ball3(4, 2.6, 1.6), fish, -1, 0, 0)] },
    snail: { moves: true, at: () => spot.copy(snail.position).add(V(0, 1.4, 0)), parts: [body(ball3(1.8, 1.6, 1.6), snail, 0, .6, 0)], shown: () => snail.visible },
    small: { at: () => spot.copy(smallAt).add(V(0, 7, 1)), parts: [G.small, G.moss] },
    stone: { at: () => spot.copy(G.slate.position).add(V(0, 2, 2.6)), parts: [G.slate] },
    wood: { at: at3(-11.5, 7.6, -2.6), parts: [G.wood] },
    pebbles: { at: at3(-14, 4.5, 6), parts: [G.pebbles] },
    cones: { at: at3(-11.2, 4.6, 3.4), parts: G.cones.children.map((c) => body(new THREE.SphereGeometry(1.35, 10, 8), scene, c.position.x, c.position.y, c.position.z)).concat(G.cones) },
    dry: { at: () => spot.set(G.extras.children[3].position.x + 7, 23, 3), parts: [G.extras.children[3]] },
    bed: { at: at3(-15, 20.6, -4.5), parts: [G.extras.children[1], G.extras.children[2]] },
    filter: { at: at3(12, 20, -7), parts: [G.filter] },
    gravel: { at: at3(0, 3.5, 6), parts: [body(new THREE.BoxGeometry(39.4, 3, 19.6), scene, 0, 1.75, 0)] },
    glass: { at: at3(0, 1, 10.4), parts: tank.children.filter((m) => m.geometry.type === 'BoxGeometry') },
    camera: { at: () => rig.localToWorld(spot.set(0, EYE.y + 2, EYE.z)), parts: [body(new THREE.BoxGeometry(3.9, 4.1, 4), rig, 0, EYE.y, EYE.z - .8)], shown: seen },
    pi: { at: () => rig.localToWorld(spot.set(0, 4.5, 1)), parts: [body(new THREE.BoxGeometry(6.4, 3.2, 9), rig, 0, 2, 1.2)], shown: seen },
  });
  let fly = null, follow = false;
  const look = (name, now) => {
    const fov = name === 'camera' ? 2 * Math.atan(240 / CAMERA.focal) * 180 / Math.PI : 34;
    filming = name === 'camera';
    follow = name === 'snail'; if (follow) { fly = null; return; }
    const [p, t] = VIEWS[name], to = V(...t), at = V(...p).sub(to).multiplyScalar(name === 'camera' ? Math.max(1, 1.33 / cam.aspect) : wideK()).add(to);
    if (now || still) { cam.position.copy(at); ctl.target.copy(to); cam.fov = fov; cam.updateProjectionMatrix(); ctl.update(); fly = null; } else fly = { t: 0, a: cam.position.clone(), b: at, c: ctl.target.clone(), d: to, e: cam.fov, f: fov };
  };
  ctl.addEventListener('start', () => { fly = null; follow = false; filming = false; canvas.dispatchEvent(new Event('free')); });

  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); scene.fog.near = 105 * wideK(); scene.fog.far = 200 * wideK(); };
  new ResizeObserver(size).observe(canvas); size(); look('angle', true);

  let clock = 0, last = 0, awake = true;
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), pos = V(0, 0, 0), dir = V(0, 0, 0);
  // Picasso swims his round. When the mouse comes close he darts away, along the same round, so he never swims into a stone.
  const LONG = swim.getLength(), CALM = LONG / 46, FAST = 30, SHY = 5;      // centimetres, and centimetres a second
  let round = 0, speed = CALM, way = 1, scared = 0, wait = 0, fins = 0, yaw = null;
  const ahead = (far) => swim.getPointAt((((round + far / LONG) % 1) + 1) % 1, pos);
  // At night, when the light of the real tank is off (10 pm to 7 am in Calgary), he lies on his leaf bed. If somebody comes too close he swims off, and comes back later.
  // The place on the leaf: a third of the way along its middle line, lying on his side, just above the raised edges, and turned the same way as the leaf.
  const mat = G.extras.children[2]; G.extras.updateMatrixWorld(true);
  const A = .25 * .33, mid = mat.localToWorld(V(0, 9.5 * Math.sin(A) / .25, 9.5 * (1 - Math.cos(A)) / .25)), head = V(0, -Math.cos(A), -Math.sin(A)).transformDirection(mat.matrixWorld), over = V(0, -Math.sin(A), Math.cos(A)).transformDirection(mat.matrixWorld);
  const BED = mid.clone().addScaledVector(over, .7), LIE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(head, V(0, 0, 0).crossVectors(over, head), over)), GATE = 1 / 8;      // GATE: where he leaves his round to go to bed
  const toBed = new THREE.CatmullRomCurve3([swim.getPoint(GATE), V(-5.6, 20, 1), V(-8, 21.3, -3.4), BED]), gate = (() => { const p = swim.getPoint(GATE); let best = 0, d = 99; for (let k = 0; k < 400; k++) { const q = swim.getPointAt(k / 400).distanceTo(p); if (q < d) { d = q; best = k / 400; } } return best; })(), LINK = toBed.getLength();
  const calgary = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Edmonton', hour: '2-digit', hourCycle: 'h23' }), isNight = night || (() => { const h = Number(calgary.format(new Date())); return h >= 22 || h < 7; });
  let dark = isNight(), nap = dark ? 1 : 0, up = 0, look4 = 0, roll = nap;      // nap: 0 = on his round, 1 = in bed
  const DAY = THINGS.fish.text, leaf = G.extras.children[3], leafX = leaf.position.x; let drift = nap;      // at night the floating leaf drifts to the side, so that we can see him in bed
  // The light: bright in the day, low and blue at night, like in the room of the real tank. It changes slowly.
  const LAMP = [new THREE.Color(0xfff4e2), new THREE.Color(0x7fa6ff)], FILL = [new THREE.Color(0xbfdcff), new THREE.Color(0x86a8ff)], leaves = new Set(); [G.big, G.small].forEach((p) => p.traverse((m) => { if (m.isMesh && m.material.emissiveIntensity === .7) leaves.add(m.material); }));
  let low3 = -1;
  const lights = (dt) => {
    const to = dark ? 1 : 0; if (low3 === to) return; low3 = low3 < 0 || !dt ? to : Math.abs(to - low3) < .004 ? to : low3 + (to - low3) * (1 - Math.exp(-dt * .5));
    const mix = (a, b) => a + (b - a) * low3;
    lamp.intensity = mix(4200, 620); lamp.color.lerpColors(...LAMP, low3); fill.intensity = mix(.55, .3); fill.color.lerpColors(...FILL, low3); sky.intensity = mix(.5, .2); scene.environmentIntensity = mix(.32, .13); leaves.forEach((m) => { m.emissiveIntensity = mix(.7, .12); });
  };
  // Dinner: small food falls on the water, and he swims up and eats it. It is pretend food: the real Picasso gets nothing.
  const PELLET = new THREE.SphereGeometry(.4, 14, 10), BROWN = new THREE.MeshStandardMaterial({ color: 0xe07a35, roughness: .7, emissive: 0x8a3a10, emissiveIntensity: .6 }), TOP = TANK.water;
  const food = [], free = V(0, 0, 0), go3 = V(0, 0, 0), aim3 = V(0, 0, 0), dish = spots.dish; let loose = false, face = 1, home = -1, chew = 0, bites = 0, nose = 0;
  // One meal a day for each visitor. The browser remembers it, also after a refresh and on the other pages.
  const today3 = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' }); let fedOn = ''; try { fedOn = localStorage.getItem('picasso-fed') || ''; } catch {}
  const plate = () => { const fed = fedOn === today3(); dish.disabled = fed; dish.style.display = fed ? 'none' : ''; dish.textContent = 'Feed Picasso'; };      // after his meal the button is gone until the next day
  plate();
  function feed() {
    if (food.length || loose || fedOn === today3()) return;
    fedOn = today3(); try { localStorage.setItem('picasso-fed', fedOn); } catch {}
    if (still) { spots.say('Yum! Thank you!', 4); return plate(); }
    bites = 0; dish.disabled = true; dish.textContent = 'Dinner time…';
    if (nap > .5) spots.say('Food? I’m awake!', 2.5);
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(PELLET, BROWN); m.position.set(-1.5 + 6 * Math.random(), TOP + 7 + i * 5, 8 + .7 * Math.random()); m.castShadow = true; m.userData = { v: 0, wet: false, a: Math.random() * 6 }; scene.add(m); food.push(m); }
  }
  dish.addEventListener('click', feed); if (tray) { dish.style.cssText = 'position:static;box-shadow:none'; tray.prepend(dish); plate(); }
  const fall = (dt) => food.forEach((m) => {
    if (!m.userData.wet) { m.userData.v += dt * 45; m.position.y -= m.userData.v * dt; if (m.position.y <= TOP) m.userData.wet = true; }
    else m.position.y = TOP + .08 * Math.sin(clock * 2.2 + m.userData.a);
  });
  const eat = (dt) => {
    if (!loose) { loose = true; home = -1; free.copy(fish.position); go3.copy(dir).multiplyScalar(4); face = dir.x < 0 ? -1 : 1; }
    chew = Math.max(0, chew - dt);
    const m = food.filter((f) => f.userData.wet).sort((a, b) => a.position.distanceToSquared(free) - b.position.distanceToSquared(free))[0];
    if (m) { const dx = m.position.x - free.x; if (Math.abs(dx) > 2.2) face = Math.sign(dx); aim3.set(m.position.x - face * 1.5, TOP - 1.15, m.position.z); }
    else if (food.length) aim3.set(1, TOP - 4, 7.6);
    else if (!chew) { if (home < 0) { let d = 1e9; for (let k = 0; k < 200; k++) { const q = swim.getPointAt(k / 200, pos).distanceToSquared(free); if (q < d) { d = q; home = k / 200; } } } swim.getPointAt(home, aim3); }
    const far = aim3.distanceTo(free), top3 = m && far < 5 ? 5 : 15;
    if (dt) { pos.subVectors(aim3, free).multiplyScalar(Math.min(top3, far * 3.2) / (far || 1)); go3.lerp(pos, 1 - Math.exp(-dt * 5)); free.addScaledVector(go3, dt); }
    const v3 = go3.length(); fish.position.copy(free); fins += dt * (1 + v3 * .06);
    if (Math.hypot(go3.x, go3.z) > Math.max(1.2, v3 * .4)) dir.copy(go3).normalize(); else dir.set(face, 0, 0);
    nose += ((m && far < 4 ? 1 : 0) - nose) * (1 - Math.exp(-dt * 6));
    if (m && far < .45 && !chew) { scene.remove(m); food.splice(food.indexOf(m), 1); chew = food.length ? .35 : .9; bites++; if (bites === 1) spots.say('Yum!', 1.6); if (!food.length) { spots.say('Yum! Thank you!', 4); } }
    if (!m && !food.length && home >= 0 && far < .6) { loose = false; nose = 0; round = home; swim.getTangentAt(round, pos); way = pos.dot(go3) < 0 ? -1 : 1; speed = way * Math.max(CALM, v3); plate(); }
  };
  const moveFish = (dt) => {
    const hungry = food.length > 0 || loose; if (food.length) fall(dt);
    lights(dt);
    drift += ((dark ? 1 : 0) - drift) * (1 - Math.exp(-dt * .25)); leaf.position.x = leafX + drift * 11.5;
    scared = Math.max(0, scared - dt); up = Math.max(0, up - dt); wait -= dt; look4 += dt; if (look4 > 5) { look4 = 0; dark = isNight(); if (!food.length && !loose) plate(); }
    THINGS.fish.text = dark ? 'He sleeps on his leaf bed. His light is off from 10 pm to 7 am.' : DAY;
    if (hungry) { up = Math.max(up, 3); scared = 0; } else if (dt && spots.near(fish.position) < (nap > .9 ? 3 : SHY)) {
      if (wait <= 0 && !nap) { const free = (s) => Math.min(spots.near(ahead(s * 5)), 12) + Math.min(spots.near(ahead(s * 10)), 12) + (s === way ? 1.5 : 0); way = free(1) >= free(-1) ? 1 : -1; wait = .6; }
      scared = .55; up = 7;
    }
    const sleepy = dark && !up, off = (((gate - round) % 1) + 1.5) % 1 - .5;       // off: how far the way to bed is, and on which side
    if (sleepy && !nap && !scared) way = off >= 0 ? 1 : -1;
    speed += (way * (scared ? FAST : sleepy ? 4 : CALM) - speed) * (1 - Math.exp(-dt * (scared ? 9 : 2.2)));
    if (!loose) fins += dt * (nap > .97 ? .3 : 1 + Math.max(0, Math.abs(speed) - CALM) * .09);
    if (hungry && !nap) eat(dt);
    else if (nap || (sleepy && Math.abs(off) * LONG < .4)) {
      const go = sleepy ? 1 : -1; if (dt) nap = Math.min(1, Math.max(0, nap + go * dt * (scared || up > 5 ? FAST : hungry ? 14 : 4 * Math.min(1, .25 + (1 - nap) * 5)) / LINK));
      round = gate; toBed.getPointAt(nap, fish.position); toBed.getTangentAt(nap, dir).multiplyScalar(go); if (nap > .97) dir.set(-1, 0, 0);     // his head to the open side
      if (!nap) speed = way * Math.abs(speed);
    } else { round = (((round + speed * dt / LONG) % 1) + 1) % 1; fish.position.copy(ahead(0)); swim.getTangentAt(round, dir).multiplyScalar(way); }
    const lie = sleepy && nap > .97 ? 1 : 0; asleep = lie === 1 && roll > .8; roll += (lie - roll) * (1 - Math.exp(-dt * (lie ? 1.2 : 9)));
    if (!loose) fish.position.y += Math.sin(clock * .9) * (.25 * (1 - nap) + .04) * (1 - roll);
    const want = Math.atan2(-dir.z, dir.x); if (yaw === null || !dt) yaw = want; else yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (1 - Math.exp(-dt * (scared ? 14 : 6)));
    fish.rotation.set(0, yaw + Math.sin(fins * 3.2) * (.06 + Math.min(.12, Math.abs(speed) * .004)) * (1 - roll), dir.y * .5 * (1 - nose) + nose * .5); if (roll > .001) fish.quaternion.slerp(LIE, Math.min(1, roll * 1.02)); fish.userData.move(fins, roll);
  };
  const placeSnail = () => {
    if (!path.length) return;
    const N = path.length - 1, far = at * sum[N]; let lo = 0, hi = Math.max(0, N - 1); while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sum[m] <= far) lo = m; else hi = m - 1; }
    const i = lo, f = i + (N ? (far - sum[i]) / (sum[i + 1] - sum[i]) : 0), A = path[i], B = path[Math.min(N, i + 1)], k = N ? f - i : 0, near = A.p.distanceTo(B.p) < 1.5, now = k < .5 ? A : B;
    if (near) snail.position.lerpVectors(A.p, B.p, k); else snail.position.copy(now.p);
    const n = near ? A.n.clone().lerp(B.n, k).normalize() : now.n.clone();
    dir.set(0, 0, 0); for (let j = Math.max(1, i - 2); j <= Math.min(N, i + 3); j++) if (path[j].place === now.place && path[j - 1].place === now.place) dir.add(path[j].p).sub(path[j - 1].p);
    dir.addScaledVector(n, -dir.dot(n)); if (dir.lengthSq() < 1e-6) dir.set(1, .3, .2).addScaledVector(n, -V(1, .3, .2).dot(n));
    dir.normalize(); m4.makeBasis(dir, n, V(0, 0, 0).crossVectors(dir, n)); q0.setFromRotationMatrix(m4); snail.quaternion.slerp(q0, still || fresh ? 1 : .12); fresh = false;
    if (now.place !== place || playing) { place = now.place; onPlace(PLACES[place][0], now.time, playing > 0); }
  };
  const frame = (dt) => {
    clock += dt; if (playing) { at = Math.min(1, at + dt / playing); if (at === 1) { playing = 0; place = ''; } } placeSnail();
    for (let n = Math.max(1, Math.ceil(dt / .05)), k = n; k--;) moveFish(dt / n);      // small steps: he keeps his speed on a slow computer
    sway.forEach((s) => { s.rotation.x = Math.sin(clock * .7 * s.userData.k + s.userData.a) * .018; s.rotation.z = Math.cos(clock * .6 * s.userData.k + s.userData.a) * .02; });
    const wp = tank.userData.water.geometry.attributes.position; for (let i = 0; i < wp.count; i++) wp.setY(i, .1 * Math.sin(wp.getX(i) * .8 + clock * 1.6) + .08 * Math.sin(wp.getZ(i) * 1.1 - clock * 1.3)); wp.needsUpdate = true; tank.userData.water.geometry.computeVertexNormals();
    if (fly) { fly.t = Math.min(1, fly.t + dt / 1.1); const e = soft(fly.t); cam.position.lerpVectors(fly.a, fly.b, e); ctl.target.lerpVectors(fly.c, fly.d, e); cam.fov = fly.e + (fly.f - fly.e) * e; cam.updateProjectionMatrix(); if (fly.t === 1) fly = null; }
    if (follow && path.length) {
      const want = snail.position.clone().add(V(-3, 5, place === 'front' ? 17 : 16)); ctl.target.lerp(snail.position, still ? 1 : .05); cam.position.lerp(want, still ? 1 : .03);
    }
    fans.forEach((f) => { f.rotation.y -= dt * 15; }); rig.visible = !filming && !inTheWay();
    ctl.update(); renderer.render(scene, cam); spots();
  };
  let drawn = 0, slow = 0;
  const loop = (t) => {
    if (t - last < 28) return requestAnimationFrame(loop);
    if (drawn++ % 5 === 0) renderer.shadowMap.needsUpdate = true;
    slow += (Math.min(200, t - last) - slow) * .05;
    if (drawn > 30 && drawn % 20 === 0 && slow > 45 && renderer.getPixelRatio() > .65) { renderer.setPixelRatio(Math.max(.65, renderer.getPixelRatio() * .8)); size(); }
    const dt = Math.min(.25, (t - last) / 1000 || 0); last = t; if (awake && !document.hidden) frame(still && !playing ? 0 : dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return {
    look, setPath, setGlow, path: () => path, find, cam, showPath: (on) => { line.visible = on; }, awake: (on) => { awake = on; },
    play: () => { if (path.length > 1) { at = 0; fresh = true; playing = Math.max(8, Math.min(180, sum.at(-1) / PACE)); } },
    stop: () => { at = 1; playing = 0; place = ''; fresh = true; },
    zoom: (k) => { fly = null; cam.position.sub(ctl.target).multiplyScalar(k).clampLength(14, 150).add(ctl.target); },
    fish, feed, food: () => food.length, ctl, test: (t, s) => { at = t; clock = s; round = (s / 46) % 1; fresh = true; },
  };
}
