# Performance & Low-End Compatibility TODO

Follow-up items remaining after the `anveshpiece` Lite-mode & low-end pass:

## 1. Lite GLB Geometry & Texture Atlas (`<= 40k` tris / `<= 10` draws)
Current `-lite.glb` files (`foosha_botanical-lite.glb` 1.66 MB / 136k tris, `egghead_botanical-lite.glb` 2.23 MB / 119k tris, `water7_cinematic-lite.glb` 2.10 MB / 284k tris, `marineford_upgraded-lite.glb` 1.09 MB / 144k tris, `logue-lite.glb` 1.20 MB / 106k tris) are much lighter than full models and never load full GLBs in Lite mode, but still exceed the strict `<= 40k` tris / `<= 10` draw-call target because `gltf-transform simplify` with border preservation retains per-material primitives and dense alpha-card clusters.
- Bake each island's materials into one `1024x1024` texture atlas in Blender (`bpy`) and decimate static geometry down to `<= 40k` tris / `<= 10` draw calls.
- Test `EXT_meshopt_compression` vs `KHR_draco_mesh_compression` decode CPU time on low-end dual-core CPUs.

## 2. `public/` Total Size Reduction (Currently `~311 MB`, Legacy Assets)
Active `/` Lite hero downloads only `~2.03 MB` before the menu (`< 15 MB` target). The large remaining size lives in legacy/unmounted assets outside `/`:
- `public/images/skypiea.gif` (`122.81 MB`) -> convert to short looping WebM/MP4 (H.264/VP9) or remove if unused.
- `public/mohitvirli.github.io-master/public/models/*-old.glb` (`22.37 MB` combined) -> delete unused reference template files.
- `public/images/flying zoro.gif` (`6.63 MB`), `public/images/sanjicooking-ezgif.com-effects.gif` (`4.42 MB`), `public/images/zone9/cookingsanji.gif` (`4.42 MB`), `public/images/logo.gif` (`4.03 MB`) -> convert to WebP/WebM.
- `public/images/title_reflection - Copy.png` (`3.18 MB`), `public/images/title_reflection.png` (`3.65 MB`), `public/images/one-piece-world-map.webp` (`6.92 MB`) -> remove duplicates / unused originals superseded by `public/images/optimized/`.
- `public/sounds/travel.mp3` (`5.34 MB`), `public/Prologue.mp3` (`2.98 MB`) -> re-encode to lower-bitrate Opus/MP3 (`64-96 kbps`).

## 3. Real Low-End Hardware & Browser Matrix Testing
Verified in headless Chromium (modern Chrome ANGLE D3D11) with `4x` CDP CPU throttling at `1366x768`, which is **not** equivalent to real old hardware:
- Test on a real **Windows 7 (2-core, 4 GB RAM, integrated GPU, `1366x768`)** machine or VM with **Chrome 109** and **Firefox ESR 115**.
- Confirm `lite` mode sustains `30 FPS` steady, no stalls `> 200 ms`, menu usable `< 8 s` on real `10 Mbps` throttled network, and verify `Portfolio2DFallback` triggers cleanly on WebGL context loss / failure.
- Test `npm run lint` cleanup across legacy `components/zones/` and `components/3d/` files (pre-existing unused-var / `no-explicit-any` errors outside this task's scope).

## 4. Minor Follow-Ups
- On `Egghead` (`140x` normalized width), pulling the camera back to `5.65x radius` fits Punk Records cleanly, leaving the `20.97`-unit Thousand Sunny very small near the bottom edge. Consider a closer alternate arrival angle or hero-ship zoom framing toggle if desired.
- Replace `<img>` with `next/image` (or keep static unoptimized `<img>` warning ignored) in `Portfolio2DFallback.tsx`.
- Run `npx update-browserslist-db@latest` periodically for `caniuse-lite`.
