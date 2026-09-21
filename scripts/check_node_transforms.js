const fs = require('fs');
const path = require('path');
const { NodeIO } = require('@gltf-transform/core');
const THREE = require('three');

async function main() {
    const io = new NodeIO();
    const glbPath = path.join(__dirname, '../public/models/thousand_sunny.glb');
    const doc = await io.read(glbPath);
    const root = doc.getRoot();
    
    console.log("Nodes in GLTF:");
    for (const node of root.listNodes()) {
        const name = node.getName();
        const mesh = node.getMesh();
        const translation = node.getTranslation();
        const rotation = node.getRotation();
        const scale = node.getScale();
        
        const hasTranslation = translation.some(v => v !== 0);
        const hasRotation = rotation.some((v, i) => i === 3 ? v !== 1 : v !== 0);
        const hasScale = scale.some(v => v !== 1);
        
        if (mesh || hasTranslation || hasRotation || hasScale) {
            console.log(`Node: "${name}"`);
            if (mesh) console.log(`  Mesh: "${mesh.getName()}"`);
            if (hasTranslation) console.log(`  Translation: [${translation.join(', ')}]`);
            if (hasRotation) console.log(`  Rotation: [${rotation.join(', ')}]`);
            if (hasScale) console.log(`  Scale: [${scale.join(', ')}]`);
        }
    }
}

main().catch(err => {
    console.error(err);
});
