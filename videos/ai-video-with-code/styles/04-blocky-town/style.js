// Style 4: blocky avatar town story. Chunky block people with smiley faces,
// studded baseplate, bright sky, little town houses, bold tilted story captions.
// Direction: constant secondary motion on every character, dramatic lighting,
// story camera that follows the action, hard cuts on captions.
import { boot, canvasTex } from '../../shared/engine3d.js';
import { baseTheme } from '../../shared/theme.js';

const theme = baseTheme({
  panelStyle: 'chunky', panelStroke: '#1b1b1b', labelStroke: '#1b1b1b', radius: 14,
  titleInk: '#fff', titleStroke: 9, titleStrokeColor: '#1b1b1b',
  bad: '#ff3b3b', good: '#00b06b', accent: '#ff9f1c',
  caption: { y: 1070, size: 56, font: '900 56px Inter', fill: '#fff', hl: '#ffe14d', stroke: 13, strokeColor: '#111', rotate: -0.025, upper: false },
});

function faceTex() {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#111'; g.fillRect(36, 40, 12, 20); g.fillRect(80, 40, 12, 20);
    g.lineWidth = 7; g.strokeStyle = '#111'; g.beginPath(); g.arc(64, 64, 30, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
  });
}

function blockHuman(THREE, { M }, spec) {
  const g = new THREE.Group();
  const pos = (o, x, y, z) => (o.position.set(x, y, z), o);
  const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };
  const skin = M(spec.skin || '#f5cd30'), shirt = M(spec.shirt || '#0d69ac'), pants = M(spec.pants || '#27ae60');
  g.add(pos(mk(new THREE.BoxGeometry(0.62, 0.62, 0.32), shirt), 0, 1.27, 0));
  const head = new THREE.Group(); pos(head, 0, 1.82, 0); g.add(head);
  const hm = mk(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 24), skin); head.add(hm);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: faceTex(), transparent: true }));
  pos(face, 0, 0, 0.205); head.add(face);
  if (spec.hair) { const h = mk(new THREE.BoxGeometry(0.44, 0.12, 0.44), M(spec.hair)); pos(h, 0, 0.24, 0); head.add(h); }
  if (spec.role === 'ai' || spec.role === 'code') { const cap = mk(new THREE.CylinderGeometry(0.23, 0.23, 0.12, 24), M(spec.role === 'ai' ? '#ff3b3b' : '#00b06b')); pos(cap, 0, 0.25, 0); head.add(cap); }
  const limb = (x, y, mat, len) => { const p = new THREE.Group(); pos(p, x, y, 0); const l = mk(new THREE.BoxGeometry(0.3, len, 0.3), mat); pos(l, 0, -len / 2 + 0.05, 0); p.add(l); g.add(p); return p; };
  const armL = limb(-0.47, 1.52, skin, 0.62), armR = limb(0.47, 1.52, skin, 0.62);
  const legL = limb(-0.155, 0.98, pants, 0.98), legR = limb(0.155, 0.98, pants, 0.98);
  return { g, head, armL, armR, legL, legR };
}

const plate = (THREE) => {
  const t = canvasTex(64, 64, (g) => { g.fillStyle = '#4caf50'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#5cc160'; g.beginPath(); g.arc(32, 32, 14, 0, 7); g.fill(); g.fillStyle = '#3f9443'; g.beginPath(); g.arc(34, 34, 14, 0.2, 2.8); g.fill(); g.fillStyle = '#5cc160'; g.beginPath(); g.arc(32, 32, 12, 0, 7); g.fill(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(28, 28);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
};

boot({
  name: 'town',
  bg: '#7ec8ff', shape: 'smooth', shadows: true, fov: 40, seg: 20,
  material: (THREE, color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o }),
  human: blockHuman, secondary: true, follow: true, moves: ['truckRight', 'pushIn', 'arcLeft', 'pedestalUp', 'arcRight'],
  floorMat: (THREE) => plate(THREE), walls: false,
  wood: '#a0522d', couch: '#ff6b6b', counter: '#d9d9d9', skin: '#f5cd30', skin2: '#f5cd30', skin3: '#f5cd30',
  narrShirt: '#6c5ce7', hair: '#3d2b1f',
  lights: (THREE, scene, SET) => {
    scene.add(new THREE.HemisphereLight('#bcd7ff', '#3a4a30', 0.55)); // dim fill
    for (const x of Object.values(SET)) {
      const rim = new THREE.DirectionalLight('#6aa8ff', 1.4); rim.position.set(x - 5, 3, -4); scene.add(rim);
      const d = new THREE.DirectionalLight('#ffc27a', 3.2); d.position.set(x + 6, 4.5, 4); d.target.position.set(x, 0, 0);
      d.castShadow = true; d.shadow.mapSize.set(1024, 1024); Object.assign(d.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
      scene.add(d, d.target);
    }
  },
  decor: (THREE, scene, { SET, box, M, pos }) => {
    const colors = ['#ff9f1c', '#2ec4b6', '#e71d36', '#9b5de5', '#f15bb5'];
    Object.values(SET).forEach((x, si) => {
      [-4.6, 4.6].forEach((dx, j) => {
        const h = new THREE.Group(); pos(h, x + dx, 0, -2.6);
        h.add(pos(box(2.2, 2.0, 2, M(colors[(si + j) % 5])), 0, 1, 0));
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.1, 4), M('#5b3a29')); roof.rotation.y = Math.PI / 4; pos(roof, 0, 2.55, 0); h.add(roof);
        h.add(pos(box(0.5, 0.9, 0.05, M('#5b3a29')), 0, 0.45, 1.01));
        scene.add(h);
      });
    });
  },
  fog: ['#7ec8ff', 16, 34], push: 0.07, camDist: 1.3,
}, theme);
