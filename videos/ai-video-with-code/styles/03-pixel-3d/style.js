// Style 3: pixelated 3D explainer. Voxel props, low-res render scaled up
// with hard pixels, bitmap font UI, bright sky and grass.
// Direction: isometric angles, quantized (3-step) shading, snappy camera
// snaps synced to each caption, no slow drifts.
import { boot, canvasTex } from '../../shared/engine3d.js';
import { baseTheme } from '../../shared/theme.js';

const theme = baseTheme({
  family: 'Unifont', panelStyle: 'pixel', radius: 0,
  font: (w, s) => `${Math.round(s / 16) * 16 || 16}px Unifont`,
  fonts: ['32px Unifont', '500 24px "JetBrains Mono"', '40px "Noto Color Emoji"'],
  panel: '#fff8e1', panelStroke: '#3b2f2f', ink: '#2b2118', titleInk: '#fff', titleStroke: 8, titleStrokeColor: '#2b2118',
  bad: '#d7263d', good: '#2fa84f', accent: '#f4a300', labelStroke: '#2b2118',
  codeBg: '#1d1b2e', codeStroke: '#f4a300', codeFont: 'Unifont',
  secretBg: '#2b2118',
  caption: { y: 1085, font: '48px Unifont', size: 48, fill: '#ffffff', hl: '#ffd23f', stroke: 10, strokeColor: '#2b2118', upper: true, pop: false },
});

const grass = (THREE) => {
  const t = canvasTex(64, 64, (g) => { g.fillStyle = '#5cb83a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#4ea232'; for (let i = 0; i < 40; i++) g.fillRect((i * 37) % 64, (i * 53) % 64, 4, 4); });
  t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14);
  return new THREE.MeshLambertMaterial({ map: t });
};

let ramp;
function steps(THREE) { // 3 tone light ramp = pixel quantized shading
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true; return ramp;
}

boot({
  name: 'pixel',
  bg: '#8fd3ff', shape: 'box', pixel: true, renderW: 180, renderH: 320, fov: 30,
  material: (THREE, color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: steps(THREE), ...o }),
  iso: true, isoDist: 10, snap: true, push: 0,
  floorMat: (THREE) => grass(THREE),
  wall: '#c8a26b', wood: '#9c6b3c', couch: '#e0553d', slotColor: '#d7263d',
  narrShirt: '#2e86de', skin: '#f1c27d', skin2: '#c68642', skin3: '#e0ac69', hair: '#4a2c17',
  lights: (THREE, scene) => {
    scene.add(new THREE.HemisphereLight('#ffffff', '#7a9a5a', 1.6));
    const d = new THREE.DirectionalLight('#fff3d6', 1.5); d.position.set(4, 8, 6); scene.add(d);
  },
  decor: (THREE, scene, { SET, box, M, pos }) => {
    // voxel clouds and trees around every set
    for (const x of Object.values(SET)) {
      for (let i = -1; i <= 1; i += 2) {
        const tr = new THREE.Group(); pos(tr, x + i * 4.5, 0, -1.2);
        tr.add(pos(box(0.4, 1.4, 0.4, M('#7a4b25')), 0, 0.7, 0));
        tr.add(pos(box(1.4, 1.2, 1.4, M('#2f8f3a')), 0, 1.9, 0));
        scene.add(tr);
      }
      const cl = new THREE.Group(); pos(cl, x + 1.5, 5.2, -1.9);
      cl.add(box(1.8, 0.5, 0.6, M('#ffffff'))); cl.add(pos(box(1, 0.5, 0.6, M('#ffffff')), 0.3, 0.4, 0)); scene.add(cl);
    }
  },
  walls: false, fog: ['#8fd3ff', 14, 30], push: 0.05, camDist: 1.2,
}, theme);
