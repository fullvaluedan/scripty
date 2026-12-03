// Style 5: photoreal-leaning 3D close-ups. Physical materials, soft shadows,
// warm key light, filmic tone mapping, tight handheld camera, grain + vignette,
// big uppercase word-by-word captions in the middle of the frame.
// Direction: slow macro pushes on details alternating with medium shots,
// realistic light; humans stay simple mannequins (no complex human modelling).
import { boot, canvasTex } from '../../shared/engine3d.js';
import { baseTheme, grain, vignette } from '../../shared/theme.js';

const theme = baseTheme({
  panel: 'rgba(15,15,18,0.82)', ink: '#f5f5f5', titleInk: '#fff', titleStroke: 9, titleStrokeColor: '#000',
  panelStroke: 'rgba(255,255,255,0.15)', radius: 14,
  bad: '#ff4d4d', good: '#3ddc84', accent: '#ffb020', muted: '#3a3a40',
  ticket: '#f3eee2', ticketInk: '#1b1b1b',
  caption: { y: 900, yEdit: 1130, size: 62, font: '900 62px Inter', fill: '#fff', hl: '#ffe600', stroke: 12, strokeColor: '#000', upper: true, pop: true },
});

const wood = (THREE) => {
  const t = canvasTex(512, 512, (g) => {
    g.fillStyle = '#6b4226'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${40 + (i % 5) * 8},${22 + (i % 3) * 6},10,0.35)`; g.lineWidth = 1 + (i % 4); g.beginPath(); const y = i * 5.7; g.moveTo(0, y); g.bezierCurveTo(170, y + Math.sin(i) * 8, 340, y - Math.cos(i) * 8, 512, y + 3); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
};
const tile = (THREE) => {
  const t = canvasTex(256, 256, (g) => { g.fillStyle = '#d9d4cc'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#b8b1a6'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128); g.strokeRect(128, 0, 128, 128); g.strokeRect(0, 128, 128, 128); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 8); return t;
};

boot({
  name: 'photoreal',
  bg: '#1a1612', shape: 'smooth', capsules: true, seg: 48, shadows: true, fov: 32,
  toneMapping: 4 /* ACESFilmic */, exposure: 1.05,
  material: (THREE, color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.0, clearcoat: 0.25, clearcoatRoughness: 0.4, ...o }),
  floorMat: (THREE, k) => new THREE.MeshStandardMaterial({ map: k === 'kitchen' || k === 'diner' ? tile(THREE) : wood(THREE), roughness: 0.6 }),
  wallMat: (THREE) => new THREE.MeshStandardMaterial({ color: '#3a3029', roughness: 0.95 }),
  skin: '#d9a07a', skin2: '#b9805b', skin3: '#e8bb98', hair: '#20140c', narrShirt: '#2f4f6f', wood: '#5a3a22', couch: '#5b4a8a',
  lights: (THREE, scene, SET) => {
    scene.add(new THREE.HemisphereLight('#ffe8cc', '#2a1f18', 0.55));
    for (const x of Object.values(SET)) {
      const key = new THREE.SpotLight('#ffd6a0', 90, 18, 0.7, 0.6, 1.6); key.position.set(x + 3.5, 6, 5); key.target.position.set(x, 1, 0);
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; scene.add(key, key.target);
      const rim = new THREE.DirectionalLight('#9cc6ff', 1.1); rim.position.set(x - 4, 4, -4); scene.add(rim);
    }
  },
  fog: ['#1a1612', 10, 22], camDist: 1.0, handheld: true, macro: true, macroDist: 1.0, moves: ['pushIn', 'arcLeft', 'pedestalUp', 'truckRight'], moveAmt: 0.06,
  post: (ctx, t) => { vignette(ctx, 0.6); grain(ctx, t, 0.1); },
}, theme);
