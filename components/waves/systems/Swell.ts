import * as THREE from "three";

// Directional wave vectors (radians per world unit), amplitude and angular speed.
// Generate both the GPU displacement and CPU buoyancy from one spectrum.
const waves = [
  [.045, .026, .85, .85],
  [.116, .068, .45, 1.15],
  [-.092, .183, .22, 1.42],
  [.29, -.155, .08, 1.8],
];

// Horizontal excursion per wave. Sum(k * excursion) < 1 prevents folding.
function drift(kx:number,kz:number,a:number) {
  return Math.min(2.1*a, .13/Math.hypot(kx,kz));
}

export function sampleSea(x: number, z: number, t: number) {
  // Invert Gerstner horizontal drift at the hull, inside the unfaded 200m zone.
  let px=x, pz=z;
  for(let iteration=0;iteration<5;iteration++){
    let ox=0, oz=0;
    for(const [kx,kz,a,w] of waves){
      const r=drift(kx,kz,a)*Math.cos(px*kx+pz*kz-w*t)/Math.hypot(kx,kz);
      ox+=kx*r;
      oz+=kz*r;
    }
    px=x-ox;
    pz=z-oz;
  }
  let height=0, dx=0, dz=0, xx=1, xz=0, zz=1;
  for (const [kx,kz,a,w] of waves) {
    const phase = px*kx + pz*kz - w*t;
    const d=drift(kx,kz,a)*Math.sin(phase)/Math.hypot(kx,kz);
    xx-=d*kx*kx; xz-=d*kx*kz; zz-=d*kz*kz;
    height += a*Math.sin(phase);
    dx += a*kx*Math.cos(phase);
    dz += a*kz*Math.cos(phase);
  }
  const det=xx*zz-xz*xz;
  return {height, dx:(zz*dx-xz*dz)/det, dz:(xx*dz-xz*dx)/det};
}

export const swellGLSL = `
uniform float uSeaTime;
varying vec2 vSlope;
varying float vHeight;
void wave(vec2 p, vec2 k, float a, float w, float excursion, inout vec3 jac, inout vec3 shift, inout vec2 slope) {
  float phase = dot(k,p) - w*uSeaTime;
  shift.y += a*sin(phase);
  shift.xz += normalize(k)*(excursion*cos(phase));
  jac -= vec3(k.x*k.x,k.x*k.y,k.y*k.y)*(excursion*sin(phase)/length(k));
  slope += k*a*cos(phase);
}
void applySwell(vec2 p, inout vec3 shift, inout vec2 slope) {
  vec3 jac=vec3(1.,0.,1.);
  ${waves.map(([x,z,a,w]) => `wave(p,vec2(${x},${z}),${a},${w},${drift(x,z,a).toFixed(8)},jac,shift,slope);`).join("\n")}
  float fade = 1. - smoothstep(200.,600.,length(p-cameraPosition.xz));
  slope = mat2(jac.z,-jac.y,-jac.y,jac.x)*slope/(jac.x*jac.z-jac.y*jac.y);
  shift *= fade;
  slope *= fade;
}
`;

// A single continuous grid avoids seams between dense foreground and horizon.
export function oceanGrid(n: number) {
  const grid = new THREE.PlaneGeometry(2,2,n,n);
  const pos = grid.attributes.position;
  const stretch = (v: number) => 210*v + 17790*Math.pow(v,31);
  for (let i=0; i<pos.count; i++) {
    pos.setXY(i,stretch(pos.getX(i)),stretch(pos.getY(i)));
  }
  return grid;
}
