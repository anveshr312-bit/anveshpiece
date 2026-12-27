import * as THREE from "three";

// Directional wave vectors (radians per world unit), amplitude and angular speed.
// Generate both the GPU displacement and CPU buoyancy from one spectrum.
const waves = [
  [.045, .026, .85, .85],
  [.116, .068, .45, 1.15],
  [-.092, .183, .22, 1.42],
  [.29, -.155, .08, 1.8],
];

export function sampleSea(x: number, z: number, t: number) {
  let height = 0, dx = 0, dz = 0;
  for (const [kx,kz,a,w] of waves) {
    const phase = x*kx + z*kz - w*t;
    height += a*Math.sin(phase);
    dx += a*kx*Math.cos(phase);
    dz += a*kz*Math.cos(phase);
  }
  return { height, dx, dz };
}

export const swellGLSL = `
uniform float uSeaTime;
varying vec2 vSlope;
varying float vHeight;
void wave(vec2 p, vec2 k, float a, float w, inout vec3 shift, inout vec2 slope) {
  float phase = dot(k,p) - w*uSeaTime;
  shift.y += a*sin(phase);
  shift.xz += normalize(k)*(.55*a*cos(phase));
  slope += k*a*cos(phase);
}
void applySwell(vec2 p, inout vec3 shift, inout vec2 slope) {
  ${waves.map(([x,z,a,w]) => `wave(p,vec2(${x},${z}),${a},${w},shift,slope);`).join("\n")}
  float fade = 1. - smoothstep(200.,600.,length(p-cameraPosition.xz));
  shift *= fade;
  slope *= fade;
}
`;

// A single continuous grid avoids seams between dense foreground and horizon.
export function oceanGrid(n: number) {
  const grid = new THREE.PlaneGeometry(2,2,n,n);
  const pos = grid.attributes.position;
  const stretch = (v: number) => 168*v + 4832*Math.pow(v,19);
  for (let i=0; i<pos.count; i++) {
    pos.setXY(i,stretch(pos.getX(i)),stretch(pos.getY(i)));
  }
  return grid;
}
