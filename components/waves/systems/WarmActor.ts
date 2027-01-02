import * as T from "three";

const yieldFrame = () => new Promise<void>(resume => requestAnimationFrame(() => resume()));

// Share the live materials and geometry, never change the actual ship's
// transforms or visibility. Use the same light counts, fog and IBL as the shot.
export async function warmActor(
  gl: T.WebGLRenderer, actor: T.Object3D, lighting: T.Scene, cancelled: () => boolean
) {
  const stage = new T.Scene();
  stage.fog = lighting.fog;
  stage.environment = lighting.environment;
  let cameraDistance = 40;
  const model = actor.clone(true);
  const maps = new Set<T.Texture>();
  model.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    node.frustumCulled = false;
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      for (const value of Object.values(mat)) if (value instanceof T.Texture) maps.add(value);
    }
  });
  // Normalize using the actor's own bounds. Never move the live rig.
  const box = new T.Box3().setFromObject(model);
  if (!box.isEmpty()) {
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3()).length();
    cameraDistance = Math.max(.1, size * 1.4);
    model.position.sub(center);
  }
  stage.add(model);
  lighting.traverseVisible(node => {
    if (node instanceof T.Light) stage.add(node.clone(false));
  });
  const camera = new T.PerspectiveCamera(52, 1, .01, 5000);
  camera.position.z = cameraDistance;
  camera.far = cameraDistance * 4;
  camera.updateProjectionMatrix();
  const target = new T.WebGLRenderTarget(32, 32);
  try {
    if (cancelled()) return;
    await gl.compileAsync(stage, camera);
    for (const map of Array.from(maps)) {
      if (cancelled()) return;
      // Already resident textures are cheap. Yield on a new upload.
      const start = performance.now();
      gl.initTexture(map);
      if (performance.now() - start > 2) await yieldFrame();
    }
    if (cancelled()) return;
    const previous = gl.getRenderTarget();
    let ready;
    try {
      gl.setRenderTarget(target);
      ready = gl.compileAsync(stage, camera);
    } finally {
      gl.setRenderTarget(previous);
    }
    await ready;
    await yieldFrame();
    if (cancelled()) return;
    const saved = gl.getRenderTarget();
    const auto = gl.shadowMap.autoUpdate;
    try {
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(target);
      gl.render(stage, camera);
    } finally {
      gl.setRenderTarget(saved);
      gl.shadowMap.autoUpdate = auto;
    }
  } finally {
    target.dispose();
  }
}
