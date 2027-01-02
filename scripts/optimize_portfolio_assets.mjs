import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, draco } from '@gltf-transform/functions';
import draco3d from 'draco3d';

const OUT_IMG_DIR = path.join(process.cwd(), 'public/images/optimized');
fs.mkdirSync(OUT_IMG_DIR, { recursive: true });

async function optimizeImages() {
  const jobs = [
    {
      name: 'world-map-v1.webp',
      src: 'source-assets/images/one-piece-world-map.webp',
      width: 2048,
      height: 1024,
      fit: 'fill',
      webp: { quality: 88, effort: 5 },
    },
    {
      name: 'title-reflection-v1.webp',
      src: 'source-assets/images/title_reflection.png',
      width: 2048,
      height: 1153,
      fit: 'inside',
      webp: { quality: 92, alphaQuality: 95, effort: 5 },
    },
    {
      name: 'helm-v1.webp',
      src: 'source-assets/images/helm.png',
      width: 192,
      height: 192,
      fit: 'contain',
      webp: { quality: 90, alphaQuality: 95, effort: 5 },
    },
    {
      name: 'cloud-v1.webp',
      src: 'source-assets/images/cloud.png',
      width: 512,
      height: 512,
      fit: 'contain',
      webp: { quality: 86, alphaQuality: 90, effort: 5 },
    },
    {
      name: 'waternormals-v1.webp',
      src: 'source-assets/images/waternormals.jpg',
      width: 512,
      height: 512,
      fit: 'fill',
      webp: { quality: 95, nearLossless: true, effort: 5 },
    },
  ];

  for (const job of jobs) {
    const outPath = path.join(OUT_IMG_DIR, job.name);
    await sharp(job.src)
      .resize(job.width, job.height, { fit: job.fit, kernel: sharp.kernel.lanczos3 })
      .webp(job.webp)
      .toFile(outPath);
    const before = fs.statSync(job.src).size;
    const after = fs.statSync(outPath).size;
    console.log(`${job.name}: ${(before / 1024).toFixed(1)} KB -> ${(after / 1024).toFixed(1)} KB`);
  }
}

async function optimizeSunny() {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });
  const doc = await io.read('public/models/thousand_sunny.glb');
  await doc.transform(dedup(), prune(), draco({ method: 'edgebreaker' }));
  const outGlb = 'public/models/thousand_sunny_v1.glb';
  await io.write(outGlb, doc);
  const before = fs.statSync('public/models/thousand_sunny.glb').size;
  const after = fs.statSync(outGlb).size;
  console.log(`thousand_sunny_v1.glb: ${(before / 1024).toFixed(1)} KB -> ${(after / 1024).toFixed(1)} KB`);
}

async function main() {
  await optimizeImages();
  await optimizeSunny();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
