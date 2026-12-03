// Style 1: 3D stickman explainer. Clean white void, black stick figures,
// Direction: painterly textured 3D world, flat 2D stickman acting in-plane,
// sharp contrast lighting, slow push-in on every shot, hard cuts on captions.
import { boot, canvasTex } from '../../shared/engine3d.js';
import { baseTheme } from '../../shared/theme.js';

const theme = baseTheme({
  panelStyle: 'chunky', panelStroke: '#111', labelStroke: '#111', radius: 16,
  titleInk: '#111', titleStroke: 0,
  caption: { y: 1090, fill: '#111', hl: '#e5484d', stroke: 12, strokeColor: '#fff', upper: true, font: '900 52px Inter' },
});

function stickHuman(THREE, { mesh, sph, M }, spec) {
  const black = new THREE.MeshBasicMaterial({ color: '#111111' }); // flat, unlit: reads as 2D
  const accent = spec.role === 'ai' ? '#e5484d' : spec.role === 'code' ? '#22a559' : null;
  const g = new THREE.Group();
  const bone = (len, r = 0.035) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), black);
  const pos = (o, x, y, z) => (o.position.set(x, y, z), o);
  g.add(pos(bone(0.62, 0.04), 0, 1.27, 0));
  const head = new THREE.Group(); pos(head, 0, 1.82, 0); g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 16), black));
  const white = new THREE.MeshBasicMaterial({ color: '#fff' });
  [-0.07, 0.07].forEach((x) => head.add(pos(new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), white), x, 0.04, 0.18)));
  if (accent) { // little hat band so the waiters read at a glance
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.16, 20), new THREE.MeshToonMaterial({ color: accent }));
    pos(hat, 0, 0.22, 0); head.add(hat);
  }
  const limb = (x, y, len) => { const p = new THREE.Group(); pos(p, x, y, 0); const l = bone(len); pos(l, 0, -len / 2, 0); p.add(l); const j = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), black); pos(j, 0, -len, 0); p.add(j); g.add(p); return p; };
  const armL = limb(-0.04, 1.54, 0.58), armR = limb(0.04, 1.54, 0.58);
  const legL = limb(-0.05, 0.97, 0.95), legR = limb(0.05, 0.97, 0.95);
  g.scale.z = 0.08; // flatten to a 2D cut-out
  return { g, head, armL, armR, legL, legR };
}

// painterly brush-stroke texture shared by all props and sets
let brush;
function brushTex(THREE) {
  if (brush) return brush;
  brush = canvasTex(512, 512, (g) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512, y = (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1 * 512;
      const v = 175 + (i * 37) % 80; g.strokeStyle = `rgba(${v},${v},${v},0.55)`; g.lineWidth = 4 + (i % 9); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 8 + (i % 7), x + 40 + (i % 30), y + (i % 11) - 5); g.stroke();
    }
  });
  brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
  return brush;
}

boot({
  name: 'stickman',
  bg: '#f7f7f4', floor: '#f7f7f4', wall: '#efefea', walls: true,
  shape: 'smooth', outline: '#1a1a1a', outlineW: 0.04, fov: 38,
  material: (THREE, color, o = {}) => new THREE.MeshStandardMaterial({ color, map: o.map || brushTex(THREE), roughness: 0.9, ...o }),
  inPlane: true, shadows: true, moves: ['pushIn'], moveAmt: 0.1,
  human: stickHuman,
  lights: (THREE, scene) => {
    scene.add(new THREE.AmbientLight('#ffffff', 0.35)); // low fill = sharp contrast
    for (const x of [0, 30, 60, 90]) {
      const d = new THREE.DirectionalLight('#fff6e8', 3.4); d.position.set(x + 5, 7, 4); d.target.position.set(x, 0, 0);
      d.castShadow = true; d.shadow.mapSize.set(1024, 1024); Object.assign(d.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
      scene.add(d, d.target);
    }
  },
  fog: ['#f7f7f4', 12, 24],
  push: 0.08, camDist: 1.25,
  post: (ctx, t) => {},
}, theme);
