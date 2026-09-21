const fs = require('fs');
const path = require('path');
const { NodeIO } = require('@gltf-transform/core');
const THREE = require('three');

async function main() {
    const io = new NodeIO();
    const glbPath = path.join(__dirname, '../public/models/thousand_sunny.glb');
    const doc = await io.read(glbPath);
    const root = doc.getRoot();
    
    const r1 = new THREE.Euler(-Math.PI / 2, 0, 0);
    const r2 = new THREE.Euler(0.1, 0.2, -0.8);
    
    const m1 = new THREE.Matrix4().makeRotationFromEuler(r1);
    const m2 = new THREE.Matrix4().makeRotationFromEuler(r2);
    const mCombined = new THREE.Matrix4().multiplyMatrices(m2, m1);
    
    let boxUnrotated = new THREE.Box3();
    let boxRotated = new THREE.Box3();
    let count = 0;
    
    for (const node of root.listNodes()) {
        const mesh = node.getMesh();
        if (mesh) {
            for (const primitive of mesh.listPrimitives()) {
                const positionAccessor = primitive.getAttribute('POSITION');
                if (positionAccessor) {
                    const arrays = positionAccessor.getArray();
                    for (let i = 0; i < arrays.length; i += 3) {
                        const x = arrays[i];
                        const y = arrays[i+1];
                        const z = arrays[i+2];
                        
                        // Unrotated
                        boxUnrotated.expandByPoint(new THREE.Vector3(x, y, z));
                        
                        // Rotated
                        const vec = new THREE.Vector3(x, y, z);
                        vec.applyMatrix4(mCombined);
                        boxRotated.expandByPoint(vec);
                        count++;
                    }
                }
            }
        }
    }
    
    console.log("UNROTATED BOUNDS:");
    console.log("Min:", boxUnrotated.min.x, boxUnrotated.min.y, boxUnrotated.min.z);
    console.log("Max:", boxUnrotated.max.x, boxUnrotated.max.y, boxUnrotated.max.z);
    console.log("Size:", boxUnrotated.max.x - boxUnrotated.min.x, boxUnrotated.max.y - boxUnrotated.min.y, boxUnrotated.max.z - boxUnrotated.min.z);
    
    console.log("\nROTATED BOUNDS:");
    console.log("Min:", boxRotated.min.x, boxRotated.min.y, boxRotated.min.z);
    console.log("Max:", boxRotated.max.x, boxRotated.max.y, boxRotated.max.z);
    console.log("Size:", boxRotated.max.x - boxRotated.min.x, boxRotated.max.y - boxRotated.min.y, boxRotated.max.z - boxRotated.min.z);
}

main().catch(err => {
    console.error(err);
});
