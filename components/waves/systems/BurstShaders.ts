/*! Ports of 00GameDevs legacy.js @ b8df661d: airburst shockwave,
 * KIND 1 radial splash, KIND 3 ballistic spray and fire explosion trails.
 * Original code (c) 2026 00GameDevs (@00vchannel). See LICENSE-00GameDevs.txt.
 * Retimed and recolored for water. No imports from the r186 runtime. */
import { swellGLSL } from "./Swell";

// Anchor the pressure front to the water at discharge, not the travelling hull.
// The surface uses the exact Gerstner spectrum and clock used by OceanSystem.
export const pressureVertex = swellGLSL + `
  varying vec2 vWave;
  uniform float age;
  void main() {
    float radius = 1.5 * min(26., .58 + max(0.,age) * 28.);
    vWave = position.xy;
    vec3 world = modelMatrix[3].xyz + vec3(position.x,0.,position.y)*radius;
    vec3 shift=vec3(0.);
    vec2 slope=vec2(0.);
    applySwell(world.xz,shift,slope);
    vSlope=slope;
    vHeight=shift.y;
    gl_Position=projectionMatrix*viewMatrix*vec4(world+shift,1.);
  }
`;

export const pressureFragment = `
  varying vec2 vWave;
  uniform float age;
  void main() {
    float r=length(vWave);
    if (r<.65 || r>1.02) discard;
    float a=atan(vWave.y,vWave.x);
    float contour=.88 + sin(a*11.+age)*.042 + sin(a*19.-age)*.021 + sin(a*5.+age)*.027;
    float width=.046 + .014*sin(a*7.+age);
    float band=1.-smoothstep(width*.4,width,abs(r-contour));
    float splash=pow(max(0.,cos(a*7.+sin(a*11.+age*6.))),14.)*exp(-abs(r-contour)*9.);
    float life=smoothstep(0.,.045,age)*(1.-smoothstep(.22,.9,age));
    float alpha=(.78*band+.48*splash)*life;
    if (alpha<.01) discard;
    gl_FragColor=vec4(.75,.96,1.,alpha);
    #include <colorspace_fragment>
  }
`;

// One quad per particle instead of re-uploading 86 animated solids every frame.
// The projected 3D velocity sets its screen-space streak direction and length.
export const dischargeVertex = `
  uniform float age;
  uniform bool landed;
  varying vec2 vUv;
  varying float vAlpha;
  vec3 path(float t, float a, vec3 seed) {
    vec2 radial=vec2(cos(a),sin(a));
    if(landed) {
      float speed=.4+seed.z*1.6;
      float h=(2.5+seed.y*3.3)*t-2.5*t*t;
      vec2 p=radial*(6.+9.*speed*t);
      return vec3(p.x,5.*h,p.y);
    }
    float r=age<0.?mix(1.,5.,clamp(-age/.3,0.,1.)) : .6+(5.+seed.z*6.)*t;
    return vec3(radial.x*r,2.7+radial.y*r,-11.-t*(36.+24.*seed.x));
  }
  void main() {
    float id=float(gl_InstanceID)+1.;
    vec3 seed=fract(id*vec3(.618034,.7548777,.4122147));
    float a=seed.x*6.2831853;
    float t=max(0.,age-seed.y*.13);
    float q=clamp(t/(landed?1.05:.71),0.,1.);
    vAlpha=age<0. ? .4*smoothstep(-.3,0.,age) :
      smoothstep(0.,.045,t)*pow(1.-q,1.7);
    vec4 mv=modelViewMatrix*vec4(path(t,a,seed),1.);
    vec4 ahead=modelViewMatrix*vec4(path(t+.008,a,seed),1.);
    vec2 dir=ahead.xy/max(.001,-ahead.z)-mv.xy/max(.001,-mv.z);
    vec2 tangent=length(dir)>.000001?normalize(dir):vec2(1.,0.);
    vec2 side=vec2(-tangent.y,tangent.x);
    float width=(.35+seed.z*.8)*(age<0.?.45:1.);
    float lengthScale=landed?4.4:10.;
    mv.xy+=width*(side*position.y+tangent*position.x*lengthScale*(1.-q*.75));
    vUv=uv;
    gl_Position=projectionMatrix*mv;
  }
`;
export const dischargeFragment = `
  uniform float age;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    float head=smoothstep(.8,.97,vUv.x);
    float heat=max(head,1.-smoothstep(.08,.27,age));
    float alpha=vAlpha*mix(.68,1.,heat)*smoothstep(0.,.2,vUv.x);
    alpha*=1.-smoothstep(.55,1.,length((vUv-.5)*2.));
    if(alpha<.005)discard;
    gl_FragColor=vec4(mix(vec3(.22,.72,.94),vec3(.96,1.,1.),heat),alpha);
    #include <colorspace_fragment>
  }
`;
