import { NodeIO } from '@gltf-transform/core';
import { draco, textureCompress, prune } from '@gltf-transform/functions';
import draco3d from 'draco3d';
import sharp from 'sharp';

async function main() {
    console.log("Loading modules...");
    const io = new NodeIO();
    io.registerDependencies({
        'draco3d.decoder': await draco3d.createDecoderModule(),
        'draco3d.encoder': await draco3d.createEncoderModule(),
    });

    console.log("Reading GLTF...");
    const document = await io.read('public/models/sunny_raw/scene.gltf');

    console.log("Applying transformations...");
    
    // Prune unused nodes/materials
    await document.transform(
        prune()
    );

    // WebP compression
    await document.transform(
        textureCompress({
            encoder: sharp,
            targetFormat: 'webp',
            quality: 85,
        })
    );

    // Draco compression
    await document.transform(
        draco({ method: 'edgebreaker' })
    );

    console.log("Saving optimized GLB...");
    await io.write('public/models/thousand_sunny.glb', document);
    console.log("Done!");
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
