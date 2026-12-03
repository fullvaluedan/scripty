// Shot grammar: programmatic camera moves applied to a base framing.
// A shot is { p: position, l: look target } (THREE.Vector3). x is 0..1 progress
// through the shot, sec is seconds into the shot. Moves follow standard
// cinematic names so a direction note maps straight to code.
export const MOVES = {
  static: () => {},
  pushIn: (s, x, sec, a = 0.12) => dolly(s, sec * a),
  pullOut: (s, x, sec, a = 0.12) => dolly(s, -sec * a),
  truckLeft: (s, x, sec, a = 0.1) => truck(s, -sec * a),
  truckRight: (s, x, sec, a = 0.1) => truck(s, sec * a),
  pedestalUp: (s, x, sec, a = 0.08) => { s.p.y += sec * a; s.l.y += sec * a; },
  pedestalDown: (s, x, sec, a = 0.08) => { s.p.y -= sec * a; s.l.y -= sec * a; },
  tiltUp: (s, x, sec, a = 0.06) => { s.l.y += sec * a; },
  tiltDown: (s, x, sec, a = 0.06) => { s.l.y -= sec * a; },
  panLeft: (s, x, sec, a = 0.08) => { s.l.x -= sec * a; },
  panRight: (s, x, sec, a = 0.08) => { s.l.x += sec * a; },
  arcLeft: (s, x, sec, a = 0.06) => arc(s, -sec * a),
  arcRight: (s, x, sec, a = 0.06) => arc(s, sec * a),
  craneUp: (s, x, sec, a = 0.1) => { s.p.y += sec * a; },
  craneDown: (s, x, sec, a = 0.1) => { s.p.y -= sec * a; },
  macroPush: (s, x, sec, a = 0.07) => dolly(s, sec * a),
  lateralDolly: (s, x, sec, a = 0.12) => truck(s, sec * a),
  pushTruck: (s, x, sec, a = 0.08) => { dolly(s, sec * a); truck(s, sec * a * 0.6); },
};

function dolly(s, d) { const dir = s.l.clone().sub(s.p).normalize(); s.p.addScaledVector(dir, d); }
function truck(s, d) { const dir = s.l.clone().sub(s.p).normalize(); const side = { x: -dir.z, z: dir.x }; s.p.x += side.x * d; s.p.z += side.z * d; s.l.x += side.x * d; s.l.z += side.z * d; }
function arc(s, ang) {
  const dx = s.p.x - s.l.x, dz = s.p.z - s.l.z; const c = Math.cos(ang), n = Math.sin(ang);
  s.p.x = s.l.x + dx * c - dz * n; s.p.z = s.l.z + dx * n + dz * c;
}

// framing variants used on hard cuts between caption lines
export const FRAMINGS = [
  { dist: 1.0, side: 0, up: 0 },      // medium
  { dist: 0.72, side: 0.5, up: 0.1 }, // closer, shifted right
  { dist: 1.15, side: -0.6, up: 0.2 },// wider, from left
  { dist: 0.85, side: 0.2, up: -0.25 },// low angle
];
export function frame(s, f) {
  const off = s.p.clone().sub(s.l);
  off.multiplyScalar(f.dist);
  s.p.copy(s.l).add(off);
  s.p.x += f.side; s.p.y += f.up;
}
