import { env, AutoModel, AutoProcessor, RawImage } from '@xenova/transformers';
import fs from 'fs';
import path from 'path';
import { Jimp } from 'jimp';

env.allowLocalModels = false;
env.useBrowserCache = false;

const inputDir = path.join(process.cwd(), 'vegapunk', 'Photos');
const outputDir = path.join(process.cwd(), 'public', 'vegapunk', 'portraits');
const envDir = path.join(process.cwd(), 'public', 'vegapunk', 'environment');

const ENV_IMAGES = ['egghead.jpg', 'egghead island.jpg', 'lab.jpg'];

async function processImages() {
  console.log('Loading background removal model...');
  const model = await AutoModel.from_pretrained('briaai/RMBG-1.4', {
    config: { model_type: 'custom' },
    dtype: 'fp32',
  });
  const processor = await AutoProcessor.from_pretrained('briaai/RMBG-1.4');
  console.log('Model loaded.');

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  if (!fs.existsSync(envDir)) fs.mkdirSync(envDir, { recursive: true });

  const files = fs.readdirSync(inputDir);

  for (const file of files) {
    const inputPath = path.join(inputDir, file);
    
    if (ENV_IMAGES.includes(file)) {
      const outPath = path.join(envDir, file);
      if (!fs.existsSync(outPath)) {
        fs.copyFileSync(inputPath, outPath);
      }
      console.log(`Copied environment image: ${file}`);
      continue;
    }

    console.log(`Processing: ${file}`);
    try {
      const ext = path.extname(file);
      const base = path.basename(file, ext);
      // We will save as webp using next/image later, but jimp supports only PNG natively for alpha. We'll save as PNG, and the next/image handles WebP conversion on the fly. We'll save with .webp extension if possible, or just .png.
      // Jimp doesn't write webp, so let's save as .png and rename the paths in our code to .png.
      const outPath = path.join(outputDir, `${base}.webp`);
      
      const image = await RawImage.read(inputPath);
      const { pixel_values } = await processor(image);
      const { output } = await model({ input: pixel_values });
      
      const mask = await RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(image.width, image.height);
      
      const jimpImage = await Jimp.read(inputPath);
      
      let idx = 0;
      for (let y = 0; y < image.height; y++) {
        for (let x = 0; x < image.width; x++) {
          const alpha = mask.data[idx++];
          const offset = (y * jimpImage.bitmap.width + x) * 4;
          jimpImage.bitmap.data[offset + 3] = alpha; // Update alpha channel
        }
      }
      
      await jimpImage.write(outPath.replace('.webp', '.png')); // Force PNG write, next/image handles optimization
      console.log(`Saved transparent PNG: ${outPath.replace('.webp', '.png')}`);
    } catch (e) {
      console.error(`Failed processing ${file}:`, e);
    }
  }
}

processImages().catch(console.error);
