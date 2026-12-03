# IRO Explains: "Everyone is making AI videos with code"

A vertical 9:16 short built entirely in code, in 7 visual styles.
Script: approved by Daniel. Captions follow the script lines in order (`shared/script.js`).
Length: about 58.6 seconds.

## Folders

| # | Style | Folder | Engine |
|---|-------|--------|--------|
| 1 | 3D stickman | `styles/01-stickman-3d` | Three.js |
| 2 | Documentary collage + data graphics | `styles/02-collage-doc-2d` | Canvas 2D |
| 3 | Pixelated 3D explainer (isometric) | `styles/03-pixel-3d` | Three.js |
| 4 | Blocky avatar town story | `styles/04-blocky-town` | Three.js |
| 5 | Photoreal-leaning 3D close-ups | `styles/05-photoreal-3d` | Three.js |
| 6 | Dark long-form documentary 3D | `styles/06-dark-doc-3d` | Three.js |
| 7 | Cinematic 2D with parallax (code approximation) | `styles/07-cinematic-2d` | Canvas 2D |

Shared code:
- `shared/script.js`: script lines, caption timing, beats
- `shared/ui.js`: overlays (labels, code editor, charts, captions, the "why viral" open loop badge)
- `shared/camera.js`: camera moves by their film names (push in, truck, arc, pedestal, macro push, lateral dolly…)
- `shared/engine3d.js`, `shared/engine2d.js`: the two scene engines
- `shared/vendor/three.module.min.js`: Three.js r170 (MIT)

## Direction applied

- Hard cuts on every caption change, except style 6 (one slow continuous dolly per beat) and style 7 (slow lateral pan with parallax drift). No fades to black.
- Style 1: painterly textured 3D world, flat 2D stickman acting in-plane, hard contrast light, slow push-in.
- Style 2: data chart layer that draws itself under each beat; cards animate in with the narration.
- Style 3: isometric angles, 3-tone quantized shading, snap moves synced to each caption, no drifts.
- Style 4: constant secondary motion on every character, dramatic warm/cool light, camera follows the waiters.
- Style 5: slow macro pushes on details alternating with medium shots; simple mannequins, no complex humans.
- Style 6: slow dollies, moody light; checked for floating or clipping meshes (added a stool so the seated narrator is not floating).
- Style 7: layered parallax, slow lateral pans.

The "change one word" beat: line 3 of the code edits from `Breakfast` to `Brunch`, and the sign in the same scene updates while the live playhead keeps moving. No restart.

## Preview and render

Preview in a browser (needs a local server because of ES modules):

```bash
cd videos/ai-video-with-code && npx http-server -p 8080
```

Open `http://localhost:8080/styles/01-stickman-3d/index.html`.

Render 720p MP4 drafts (needs Node, Playwright with Chromium, and ffmpeg):

```bash
node render/render.mjs 01-stickman-3d 02-collage-doc-2d 03-pixel-3d 04-blocky-town 05-photoreal-3d 06-dark-doc-3d 07-cinematic-2d
```

Output goes to `out/` (not committed). The drafts are silent: no voiceover is included.
