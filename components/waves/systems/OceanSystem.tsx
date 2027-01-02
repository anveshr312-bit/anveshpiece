"use client";
import { assetPath } from "@/lib/assetPath";

import { returnTime, TOUCHDOWN } from "./SkyReturn";
import { streamPhase } from "./Ascent";
import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { swellGLSL, oceanGrid } from "./Swell";
import { ports, coasts } from "./WorldTrajectory";
import { Water } from "three-stdlib";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";
import { journeyManager, JourneyPhase } from "./JourneyManager";

import { daylight } from "./EnvironmentController";
import { graphicsQuality, type ResolvedQualityTier } from "./GraphicsQuality";

// Patch Three.js Water shader once per Water instance for rich maritime color depth,
// clean Fresnel, title reflection contrast preservation, and hull/wake contact ripples.
function patchMaritimeWaterShader(water: Water) {
  const mat = water.material as THREE.ShaderMaterial;

  const reef=ports.find(port=>port.id==="fishman-island")!;
  mat.uniforms.sunDirection = daylight.direction;
  mat.uniforms.uSunset = daylight.sunset;
  mat.uniforms.uStorm = daylight.storm;
  mat.uniforms.uAirborne = { value: 0 };
  mat.uniforms.uLanding = {value:-1};
  mat.uniforms.uLightning = daylight.lightning;
  mat.uniforms.uHorizon = daylight.horizon;
  mat.uniforms.uCoast = { value: new THREE.Vector3(0,0,-1) };
  mat.uniforms.uReef = { value:new THREE.Vector2(reef.x,reef.z) };
  mat.uniforms.uShipPos = { value: new THREE.Vector3(43, -1, -191.2) };
  mat.uniforms.uShipDir = { value: new THREE.Vector2(-0.55, 0.83) };
  mat.uniforms.uTrail = { value: Array.from({length: 32}, () => new THREE.Vector3(0,0,5)) };
  mat.uniforms.uTrailCount = { value: 0 };
  mat.uniforms.uBounds = { value: new THREE.Vector4() };
  mat.uniforms.uShipActive = { value: 0.0 };

  // Match declarations independently of minification. Commit all edits together.
  const source = mat.fragmentShader;
  const normal = /vec3\s+surfaceNormal\s*=\s*normalize\s*\(\s*[^;]*;/;
  const lighting = /sunLight\s*\(\s*surfaceNormal\s*,\s*eyeDirection\b[^;]*;[\s\S]*?vec3\s+albedo\s*=\s*mix\s*\([^;]*;/;
  const alphaDecl = /uniform\s+float\s+alpha\s*;/;
  if (!normal.test(source) || !lighting.test(source) || !alphaDecl.test(source)) {
    console.warn("Ocean shader layout changed. Using stock Water.");
    return;
  }
  const vertex = mat.vertexShader;
  if (!vertex.includes("mirrorCoord = modelMatrix") || !vertex.includes("modelViewMatrix * vec4( position, 1.0 )")) {
    console.warn("Water vertex shader changed. Using stock Water.");
    return;
  }
  mat.uniforms.uBreaker = { value: new THREE.Vector3(0,0,-1) };
  mat.uniforms.uStream = {value:new THREE.Vector3(0,0,-1)};
  mat.uniforms.uSeaTime = { value: 0 };
  mat.vertexShader = "uniform vec3 uBreaker; uniform vec3 uStream;\n"+swellGLSL + vertex
    .replace("mirrorCoord = modelMatrix * vec4( position, 1.0 );", `
      mirrorCoord = modelMatrix * vec4( position, 1.0 );
      vec2 origin = mirrorCoord.xz;
      vec3 shift = vec3(0.);
      vec2 slope = vec2(0.);
      applySwell(origin, shift, slope);
      if(uStream.z>=0.){
        float r=length(origin-uStream.xy);
        float calm=smoothstep(0.,.1,uStream.z)*(1.-smoothstep(.29,.4,uStream.z))*(1.-smoothstep(18.,48.,r));
        shift*=1.-calm;
        slope*=1.-calm;
        shift.y+=calm*(-1.65*exp(-.0025*r*r)+smoothstep(.13,.28,uStream.z)*1.2*exp(-.033*(r-13.)*(r-13.)));
      }
      if(uBreaker.z>0.){
        // Form the lip on the same displaced grid as the swell. The crest
        // travels toward the lens and folds forward over the steeper face.
        vec2 axis=normalize(cameraPosition.xz-uBreaker.xy);
        vec2 ray=cameraPosition.xz-origin;
        float across=dot(ray,vec2(-axis.y,axis.x));
        float t=uBreaker.z;
        float rise=smoothstep(.32,1.13,t)*(1.-smoothstep(1.55,2.25,t));
        float ridge=26.-7.*t+1.2*sin(.28*across+4.*t);
        float d=dot(ray,axis)-ridge;
        float peak=rise*exp(-d*d*.032)*(1.-smoothstep(25.,50.,abs(across)));
        shift.y+=peak*(21.+1.8*sin(across*.54+5.*t));
        shift.xz+=axis*peak*peak*5.;
        slope+=axis*clamp(d*peak*.74,-1.6,1.6);
      }
      mirrorCoord.xyz += shift;
      vSlope = slope;
      vHeight = shift.y;`)
    .replace("modelViewMatrix * vec4( position, 1.0 )", "viewMatrix * worldPosition");

  const declared = source.replace(alphaDecl, `uniform float alpha;
uniform vec3 uTrail[32];
uniform int uTrailCount;
uniform vec4 uBounds;
varying vec2 vSlope;
varying float vHeight;
uniform vec3 uHorizon;
uniform float uSunset;
uniform float uStorm;
uniform vec3 uBreaker;
uniform vec3 uStream;
uniform float uAirborne;
uniform float uLanding;
uniform float uLightning;
uniform vec2 uReef;
uniform vec3 uCoast;
uniform vec3 uShipPos;
uniform vec2 uShipDir;
uniform float uShipActive;`
  );

  // Hull contact belongs to the hull; older foam stays fixed in world space.
  const rippled = declared.replace(normal,
    `$&
    float detailFade = 1.0 - smoothstep(125.0, 430.0, length(cameraPosition - worldPosition.xyz));
    float gain = mix(0.18, 0.38, detailFade);
    vec2 swell = vec2(
      sin(dot(worldPosition.xz, vec2(.078, .046)) + time * 1.3),
      cos(dot(worldPosition.xz, vec2(-.055, .107)) - time * 1.6)
    );
    surfaceNormal.xz *= gain;
    surfaceNormal.xz += swell * .032 - vSlope;

    vec2 toFrag = worldPosition.xz - uShipPos.xz;
    float shipDist = length(toFrag);
    vec2 fragDir = toFrag / max(shipDist, 0.001);

    float alongDist = -dot(toFrag, uShipDir);
    vec2 perpDir = vec2(-uShipDir.y, uShipDir.x);
    float perpDist = abs(dot(toFrag, perpDir));

    // Tight waterline foam rim broken up by surface waves (avoids flat soft oval halo)
    float hullEllip = length(vec2((alongDist + .55) / 9.45, perpDist / 5.55));
    float hullRimBand = exp(-108.0 * (hullEllip - 1.0) * (hullEllip - 1.0)) * uShipActive;
    float foamBreakup = clamp(0.4 + noise.y * 1.8 + .18 * sin(shipDist * 1.45 - time * 4.2 + noise.x * 9.), 0.0, 1.0);
    float hullRim = hullRimBand * (.12 + .88 * foamBreakup);

    surfaceNormal.xz += fragDir * sin(hullEllip * 14.0 - time * 4.5) * hullRim * .06;
    surfaceNormal = normalize(surfaceNormal);`
  );

  // Replace default pale specular/scatter/reflectance block with rich maritime ocean grading
  const maritimeLightingBlock = `sunLight( surfaceNormal, eyeDirection, 140.0, 1.15, 0.35, diffuseLight, specularLight );

    float distance = length(worldToEye);

    // Filter *inside* the mirror frustum. In particular, the border texel
    // must never be dragged across the sea by CLAMP_TO_EDGE.
    float atSea = smoothstep(90.,165.,length(uShipPos.xz-vec2(43.,-191.2)));
    vec2 mirrorUV = mirrorCoord.xy / max(.001,mirrorCoord.w);
    vec2 ripple = clamp(surfaceNormal.xz,vec2(-.45),vec2(.45));
    vec2 distortion = ripple*(.001+1./max(12.,distance))*distortionScale;
    distortion += atSea * (ripple*vec2(.012,.046)+noise.xy*vec2(.012,.031));
    vec2 projected = mirrorUV+distortion;
    vec2 edgeDist=min(projected,1.-projected);
    float valid = smoothstep(.001,.044,min(edgeDist.x,edgeDist.y));
    vec2 uvMirror=clamp(projected,.003,.997);
    vec3 reflectionSample=texture2D(mirrorSampler,uvMirror).rgb;
    #ifdef FILTER_MIRROR
      vec2 blur=vec2(.0014,.005+.006*abs(ripple.x))*atSea;
      reflectionSample=reflectionSample*.5+
        (texture2D(mirrorSampler,uvMirror-blur).rgb+texture2D(mirrorSampler,uvMirror+blur).rgb)*.25;
    #endif
    reflectionSample=mix(reflectionSample,uHorizon*.65,uAirborne);
    valid = mix(1.,valid,atSea);
    // Let sky light tint the surface while dark hulls retain their silhouette.
    float skyLight=smoothstep(.16,.53,dot(reflectionSample,vec3(.21,.72,.07)));
    reflectionSample=mix(reflectionSample,min(reflectionSample,vec3(.42,.62,.76)),atSea*skyLight);
    float theta = clamp(dot(eyeDirection, surfaceNormal), 0.0, 1.0);
    float rf0 = 0.028;
    float fresnel = rf0 + ( 1.0 - rf0 ) * pow( ( 1.0 - theta ), 4.8 );
    float skyReflectance=mix(.045,.48,fresnel)*(1.-.52*atSea*skyLight);

    // Two independently moving scales break up swell bands into physical water ripples.
    vec2 seaUV = worldPosition.xz;
    float fleck = texture2D(normalSampler, seaUV * .014 + vec2(.05,-.03)*time).x
                + texture2D(normalSampler, seaUV.yx * .043 - vec2(.09,.04)*time).y - 1.;
    // Suppress undersampled swell on the sparse outer rings of the mesh.
    float band = vHeight*(1.-smoothstep(193.,405.,distance)) + .34*fleck;
    band += .17*swell.x+.12*swell.y;
    // Natural low-saturation maritime water palette (real sea has weight & depth, never neon cyan)
    vec3 trough = mix(vec3(.004,.016,.048), vec3(.003,.007,.018), uStorm);
    vec3 lagoon = mix(vec3(.007,.062,.155), vec3(.006,.024,.048), uStorm);
    vec3 crest = mix(vec3(.018,.175,.225), vec3(.018,.055,.075), uStorm);
    vec3 foamWhite = mix(vec3(.66,.75,.79), vec3(.52,.60,.66) + uLightning * .35, uStorm);
    vec3 bodyColor = mix(trough,lagoon,smoothstep(-1.58,.38,band));
    bodyColor = mix(bodyColor,crest,smoothstep(.18,1.28,band)*(.52 + .22*uStorm));
    float lip = vHeight + .75*fleck;
    float harbor = (1.-atSea)*(1.-smoothstep(155.,270.,length(seaUV-vec2(0.,-216.))));
    bodyColor = mix(bodyColor,vec3(.008,.106,.25),harbor*.38);
    float cap = (1.-.94*harbor) * smoothstep(mix(1.04,.62,uStorm),mix(1.21,.96,uStorm),lip)
      * (.24+.65*smoothstep(-.04,.14,fleck+noise.y*.35)) * detailFade;
    // Subtle, tightly-hugged coastal blend so islands sit naturally in the SAME ocean
    // (no circular turquoise pancake and no artificial outer white breaker ring).
    vec2 coast = seaUV-uCoast.xy;
    float shore = length(coast)-uCoast.z;
    shore += 3.2*sin(coast.x*.18+cos(coast.y*.23)) + 1.4*cos(coast.y*.31+coast.x*.14) + fleck*3.5;
    float shoalScale=clamp(uCoast.z/48.,1.,2.2);
    float shallow = (1.-smoothstep(-1.0, 9.5*shoalScale, shore)) * (1.-uStorm*.65);
    float breaker = 0.;
    if(shallow>0.005) {
      vec3 coastalTint = mix(lagoon, vec3(.011,.085,.150), .45 + .45*clamp(fleck+.5,0.,1.));
      bodyColor = mix(bodyColor, coastalTint, shallow * 0.28);
    }
    // Thin darker ambient-occlusion strip right at the island cliff waterline
    bodyColor *= 1.-.34*(1.-smoothstep(-2., 5.5, shore));
    float wakeFoam = 0.;
    if (uTrailCount > 1 && all(greaterThanEqual(seaUV,uBounds.xy)) && all(lessThanEqual(seaUV,uBounds.zw))) {
      float nearest = 1e6;
      float age = 4.;
      for (int i=1; i<32; ++i) {
        if (i >= uTrailCount) break;
        vec3 a = uTrail[i-1], b = uTrail[i];
        vec2 v = b.xy-a.xy;
        vec2 q = seaUV-a.xy;
        float h = clamp(dot(q,v)/max(dot(v,v),.0001),0.,1.);
        vec2 offset = q-h*v;
        float d2 = dot(offset,offset);
        if (d2 < nearest) {
          nearest = d2;
          age = mix(a.z,b.z,h);
        }
      }
      float decay=1.-smoothstep(.14,3.85,age);
      float width=2.4+age*2.9;
      // Advection follows the sampled path. Foam gathers along the two
      // choppy banks and peels away into islands of bubbles.
      vec2 foamUV=seaUV+1.55*swell+age*vec2(.93,-.54);
      float eddy=texture2D(normalSampler,foamUV*.027+time*.018).x-.5;
      float grains=texture2D(normalSampler,foamUV.yx*.122-time*.041).y-.5;
      float curls=sin(foamUV.x*.86+3.*sin(foamUV.y*.41+time))
        *cos(foamUV.y*1.44+2.*sin(foamUV.x*.69-time*.7));
      float bubbly=.68*fleck+1.35*eddy+.94*grains+.45*curls;
      float radius=sqrt(nearest)/width+bubbly*.91+.16*sin(foamUV.x*.46+foamUV.y*.37);
      float bank=smoothstep(.38,.77,radius)*(1.-smoothstep(.82,1.29,radius));
      float flecks=smoothstep(.01,.20,grains*1.8+fleck*.7+curls*.33+eddy-.12*age);
      float churn=(1.-smoothstep(.15,1.1,radius))*(.14+.86*flecks);
      wakeFoam=decay*uShipActive*min(.9,bank*(.025+.91*flecks)+churn*.84);
    }
    vec3 waterBody = bodyColor + diffuseLight * vec3(0.04, 0.10, 0.16);
    waterBody *= 1.0 - 0.68 * uShipActive * (1.0 - smoothstep(1.04, 1.52, hullEllip));
    waterBody = mix(waterBody, foamWhite, clamp(wakeFoam + hullRim * .74
      + breaker + cap, 0., .92));
    // Grounded sun glitter & subtle dual-lobe specular path across swells (day + evening)
    vec3 sunN = normalize(sunDirection);
    vec3 reflRay = reflect(-sunN, surfaceNormal);
    if(uLanding>=0.){
      float edge=length(vec2(alongDist*.76,perpDist))+noise.y*9.+sin(alongDist*1.22+time)*.86-(5.+uLanding*16.);
      float wash=exp(-.072*edge*edge)*(1.-smoothstep(.36,2.12,uLanding));
      waterBody=mix(waterBody,foamWhite,wash*(.12+.68*foamBreakup));
    }
    float specTight = pow(max(dot(reflRay, eyeDirection), 0.), 260.);
    float specBroad = pow(max(dot(reflRay, eyeDirection), 0.), 26.);
    waterBody *= mix(vec3(1.), vec3(1., .91, .84), uSunset);
    vec3 sunCol = mix(vec3(1., .94, .82), vec3(1., .56, .20), uSunset);
    waterBody += sunCol * (specTight * 0.95 + specBroad * 0.08 + uSunset * smoothstep(.30, .54, specTight + fleck * .42) * .38);


    // Preserve bright reflected artwork (ANVESH title & sunny sails) clearly above sky background
    float reflLuma = dot(reflectionSample, vec3(0.299, 0.587, 0.114));
    // Fine strokes lose luminance when downsampled into smaller mirror targets.
    float brightFeature = smoothstep(.26, .73, reflLuma);
    // The reflected title occupies only the foreground of the menu.
    // Do not boost distant sky or reflected clouds as if they were lettering.
    float titleBand=1.-smoothstep(.36,.47,mirrorUV.y);
    float artwork=harbor*brightFeature*titleBand*(1.-atSea)*smoothstep(.04,.14,min(edgeDist.x,edgeDist.y));
    float finalReflectance = mix(skyReflectance * (1.-.35*shallow), .94, artwork);
    // Feather mirror frustum edges smoothly so no hard rectangular darker border ever appears
    float smoothEdge = smoothstep(.0, .14, min(edgeDist.x, edgeDist.y));
    finalReflectance *= mix(1., smoothEdge, atSea);
    finalReflectance *= 1.-.97*smoothstep(375.,605.,distance)*(1.-artwork);
    finalReflectance *= 1.-.72*max(wakeFoam,breaker)*(1.-artwork);

    vec3 reflectedColor = reflectionSample * (1. + .24*artwork) + specularLight * mix(0.22, 0.08, brightFeature);
    // Avoid getShadowMask() on ocean plane (hard ±72m rectangular shadow frustum box while sailing)
    vec3 albedo = mix(waterBody, reflectedColor, finalReflectance);
    // A broken glittering road leads toward the sun in both daylight and golden hour
    vec2 toSun = normalize(sunDirection.xz);
    float line = dot(-eyeDirection.xz,toSun);
    float path = smoothstep(.962,1.,line + .024*fleck);
    float sparks = smoothstep(.08,.25,fleck + noise.x*.36 + vSlope.y);
    albedo += mix(vec3(1.,.94,.80), vec3(1.,.62,.21), uSunset)
      * path * mix(0.32, 1.0, uSunset) * (1. - uStorm) * (.08 + 1.35 * sparks);
    albedo += vec3(0.18, 0.24, 0.34) * uLightning * fresnel * 1.4;
    if(uStream.z>=0.){
      vec2 q=seaUV-uStream.xy;
      float r=length(q),a=atan(q.y,q.x);
      float calm=smoothstep(0.,.11,uStream.z)*(1.-smoothstep(.34,.44,uStream.z));
      albedo=mix(albedo,vec3(.004,.019,.042),.86*calm*(1.-smoothstep(16.,45.,r)));
      float swirl=smoothstep(.13,.255,uStream.z)*(1.-smoothstep(.46,.65,uStream.z));
      float curl=sin(a*6.+r*1.36+uStream.z*110.+sin(a*9.+r*.31)+fleck*5.);
      float foam=exp(-.14*pow(abs(r-13.-curl*1.35),2.));
      float spiral=smoothstep(.52,.99,curl+fleck)*smoothstep(3.,9.,r)*(1.-smoothstep(13.,23.,r));
      albedo=mix(albedo,foamWhite,swirl*min(.94,foam*.66+spiral*.57));
    }
    if(uBreaker.z>0.){
      float lipFoam=smoothstep(5.,12.,vHeight+fleck*5.+noise.x*2.);
      float lace=sin(worldPosition.y*4.+fleck*19.+time*8.);
      albedo=mix(albedo,foamWhite,lipFoam*(.48+.36*fleck+.14*lace));
    }
    // Refract the eye ray at the surface and solve the underwater sphere intersection.
    if (length(seaUV-uReef)<170.) {
      vec3 ray = refract(-eyeDirection,normalize(vec3(surfaceNormal.x*.24,1.,surfaceNormal.z*.24)),.75);
      vec3 center = vec3(uReef.x,-100.,uReef.y) - worldPosition.xyz;
      float r = length(center - dot(center,ray)*ray)/85.;
      float rim = 1.-smoothstep(.0,.09,abs(r-.97));
      float pearl = 1.-smoothstep(.96,1.,r);
      albedo = mix(albedo,vec3(.14,.91,.89),pearl*(.48+.16*sin(25.*r-time)));
      albedo += vec3(.38,1.,.95)*rim;
    }
    albedo = mix(albedo, uHorizon, smoothstep(2400.,12000.,distance));`;

  mat.fragmentShader = rippled.replace(lighting, maritimeLightingBlock);
  mat.needsUpdate = true;
}

function LiteOcean({
  phaseInfoRef,
  waterNormals,
  reducedMotion,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  waterNormals: THREE.Texture;
  reducedMotion: boolean;
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      uNormals: { value: waterNormals },
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uHorizon: daylight.horizon,
      uSunset: daylight.sunset,
      uSun: daylight.direction,
    }),
    [waterNormals]
  );

  useFrame(({ camera }, delta) => {
    if (!meshRef.current || !matRef.current) return;
    const dt = Math.min(delta, 0.1);
    meshRef.current.position.x = Math.round(camera.position.x / 16) * 16;
    meshRef.current.position.z = Math.round(camera.position.z / 16) * 16;
    if (!reducedMotion) uniforms.uTime.value += dt * 0.25;
    const { phase, phaseProgress } = phaseInfoRef.current;
    const target = phase === WorldPhase.BREAKTHROUGH ? phaseProgress : isPhaseAtLeast(phase, WorldPhase.OCEAN) ? 1 : 0;
    uniforms.uAlpha.value = THREE.MathUtils.damp(uniforms.uAlpha.value, target, 6.0, dt);
    meshRef.current.visible = uniforms.uAlpha.value > 0.02;
  });

  return (
    <mesh ref={meshRef} rotation-x={-Math.PI / 2} position={[0, -3, 0]} visible={false}>
      <planeGeometry args={[28000, 28000, 1, 1]} />
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`
          varying vec3 vWPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `}
        fragmentShader={`
          precision mediump float;
          uniform sampler2D uNormals;
          uniform float uTime;
          uniform float uAlpha;
          uniform vec3 uHorizon;
          uniform float uSunset;
          uniform vec3 uSun;
          varying vec3 vWPos;
          void main() {
            vec2 uv1 = vWPos.xz * 0.0055 + vec2(uTime * 0.14, -uTime * 0.08);
            vec2 uv2 = vWPos.zx * 0.011 - vec2(uTime * 0.11, uTime * 0.07);
            vec2 n = (texture2D(uNormals, uv1).xy + texture2D(uNormals, uv2).xy) - 1.0;
            vec3 eye = normalize(cameraPosition - vWPos);
            float dist = length(cameraPosition - vWPos);
            float fres = pow(1.0 - max(eye.y, 0.0), 3.4);
            vec3 deep = mix(vec3(0.012, 0.075, 0.21), vec3(0.025, 0.045, 0.12), uSunset);
            vec3 mid = mix(vec3(0.024, 0.18, 0.36), vec3(0.095, 0.085, 0.15), uSunset);
            vec3 sky = mix(vec3(0.18, 0.44, 0.72), vec3(0.62, 0.34, 0.20), uSunset);
            vec3 col = mix(deep, mid, clamp(0.46 + (n.x + n.y) * 0.85, 0.0, 1.0));
            col = mix(col, sky, clamp(fres * 0.28, 0.0, 0.38));
            float spec = pow(max(dot(reflect(-normalize(uSun), normalize(vec3(n.x * 0.24, 1.0, n.y * 0.24))), eye), 0.0), 42.0);
            col += mix(vec3(1.0, 0.94, 0.80), vec3(1.0, 0.58, 0.22), uSunset) * spec * 0.55;
            col = mix(col, uHorizon, smoothstep(5500.0, 16000.0, dist));
            gl_FragColor = vec4(col, uAlpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}

export function OceanSystem({
  isFreeRoam,
  phaseInfoRef,
  velocityRef,
  waterResolution = 256,
  anisotropy = 4,
  reducedMotion = false,
  tier = "high",
  mirrorEveryNFrames = 1,
}: {
  isFreeRoam: boolean;
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  velocityRef: MutableRefObject<number>;
  descentDistanceRef?: MutableRefObject<number>;
  waterResolution?: number;
  anisotropy?: number;
  reducedMotion?: boolean;
  tier?: ResolvedQualityTier;
  mirrorEveryNFrames?: number;
}) {
  const portrait = useThree(state=>state.size.height>state.size.width);
  const groupRef = useRef<THREE.Group>(null);
  const waterRef = useRef<Water | null>(null);
  const oceanAlphaRef = useRef(0);
  const mirrorFrameRef = useRef(0);

  // Lock Water architecture, render target resolution & anisotropy ONCE at mount.
  // Runtime tier changes only adjust mirror update cadence via refs (NEVER recreate Water!).
  const lockedRef = useRef<{
    isLite: boolean;
    waterRes: number;
    aniso: number;
    portrait: boolean;
  } | null>(null);
  if (!lockedRef.current) {
    const assetTier = graphicsQuality.assetTier;
    const isLite = assetTier === "lite" || waterResolution <= 0;
    lockedRef.current = {
      isLite,
      waterRes: isLite ? 0 : Math.max(128, waterResolution),
      aniso: Math.max(1, anisotropy),
      portrait,
    };
  }
  const locked = lockedRef.current;

  const tierRef = useRef<ResolvedQualityTier>(tier);
  const mirrorRateRef = useRef<number>(Math.max(1, mirrorEveryNFrames));
  tierRef.current = tier;
  mirrorRateRef.current = Math.max(1, mirrorEveryNFrames);

  // Load optimized seamless water normal map once
  const waterNormals = useMemo(() => {
    const loader = new THREE.TextureLoader();
    graphicsQuality.beginBusy("tex:waternormals");
    const tex = loader.load(
      assetPath("/images/optimized/waternormals-v1.webp"),
      () => {
        graphicsQuality.endBusy("tex:waternormals");
        journeyManager.setOceanReady(true);
      },
      undefined,
      () => {
        graphicsQuality.endBusy("tex:waternormals");
        journeyManager.setOceanReady(true);
      }
    );
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = locked.aniso;
    return tex;
  }, [locked.aniso]);

  useEffect(() => {
    return () => {
      waterNormals.dispose();
    };
  }, [waterNormals]);

  const geometry = useMemo(() => oceanGrid(locked.waterRes >= 512 ? 160 : 96), [locked.waterRes]);
  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Construct Water ONCE for the entire voyage; runtime tier changes only adjust mirrorEveryNFrames & island masking
  useEffect(() => {
    if (locked.isLite) return;
    const host = groupRef.current;
    if (!host) return;

    const texW = locked.waterRes;
    const texH = locked.portrait ? Math.max(192, locked.waterRes) : locked.waterRes;
    const water = new Water(geometry, {
      textureWidth: texW,
      textureHeight: texH,
      waterNormals,
      sunDirection: daylight.direction.value,
      sunColor: 0xfff3dc,
      waterColor: 0x1763a2,
      distortionScale: 2.3,
      fog: false,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -3, 0);
    water.visible = false;

    if (locked.waterRes >= 512) (water.material as THREE.ShaderMaterial).defines.FILTER_MIRROR = 1;
    patchMaritimeWaterShader(water);

    const origOnBeforeRender = water.onBeforeRender;
    let cachedTitleMesh: THREE.Object3D | undefined;
    const mirrorHidden: THREE.Object3D[] = [];
    water.onBeforeRender = function (renderer, sc, cam, geo, mat, grp) {
      if (
        oceanAlphaRef.current <= 0.02 ||
        (journeyManager.phase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95)
      ) {
        return;
      }
      // No ship reflection hundreds of feet above the water. Resume before touchdown.
      const airborne = journeyManager.skypieaAscent==="swapping" || journeyManager.skypieaAscent==="ascending" ||
        (journeyManager.skypieaAscent==="descending" &&
          returnTime(journeyManager.skypieaAscentProgress)<TOUCHDOWN-.58);
      (mat as THREE.ShaderMaterial).uniforms.uAirborne.value = airborne ? 1 : 0;
      if (airborne) return;
      const rate = mirrorRateRef.current;
      if (rate > 1) {
        mirrorFrameRef.current = (mirrorFrameRef.current + 1) % rate;
        if (mirrorFrameRef.current !== 0) return;
      }
      if (!cachedTitleMesh) {
        cachedTitleMesh = sc.getObjectByName("ReflectionTitleMesh");
      }
      const shouldReflect = Boolean(cachedTitleMesh?.userData?.shouldReflect);
      if (cachedTitleMesh && shouldReflect) {
        cachedTitleMesh.visible = true;
      }
      const hideIslandsInMirror = tierRef.current === "low";
      mirrorHidden.length = 0;
      sc.traverse((obj) => {
        if (!obj.visible) return;
        if (obj.userData?.skipMirror || (hideIslandsInMirror && obj.userData?.isIslandRoot)) {
          obj.visible = false;
          mirrorHidden.push(obj);
        }
      });
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      try {
        origOnBeforeRender.call(this, renderer, sc, cam, geo, mat, grp);
      } finally {
        renderer.shadowMap.autoUpdate = prevShadowAuto;
        for (let i = 0; i < mirrorHidden.length; i++) mirrorHidden[i].visible = true;
        mirrorHidden.length = 0;
        if (cachedTitleMesh) cachedTitleMesh.visible = false;
      }
    };

    host.add(water);
    waterRef.current = water;

    return () => {
      host.remove(water);
      waterRef.current = null;
      const mat = water.material as THREE.ShaderMaterial;
      const rt = mat.uniforms?.mirrorSampler?.value as THREE.WebGLRenderTarget | undefined;
      if (rt && typeof rt.dispose === "function") {
        rt.dispose();
      }
      mat.dispose();
    };
  }, [geometry, waterNormals, locked]);

  useFrame(({camera, clock}, delta) => {
    const water = waterRef.current;
    if (!water) return;
    // Snap the dense centre of the grid while keeping waves in world coordinates.
    water.position.x = Math.round(camera.position.x / 4) * 4;
    water.position.z = Math.round(camera.position.z / 4) * 4;

    const dt = Math.min(delta, 0.1);
    const mat = water.material as THREE.ShaderMaterial;

    // A single coast uniform keeps the fragment cost independent of port count.
    // Each patch fades completely outside its cove, before another can take over.
    let closest = Infinity;
    for (const coast of coasts) {
      const dx = coast.x - journeyManager.shipPosition.x;
      const dz = coast.y - journeyManager.shipPosition.z;
      const d2 = dx*dx + dz*dz;
      if (d2 < closest) {
        closest = d2;
        mat.uniforms.uCoast.value.copy(coast);
      }
    }
    const anchor=journeyManager.skypieaAnchor;
    mat.uniforms.uBreaker?.value.set(anchor.x,anchor.z,!reducedMotion && journeyManager.skypieaAscent==="swapping"?journeyManager.skypieaAscentProgress*2.76:-1);
    mat.uniforms.uStream?.value.set(anchor.x,anchor.z,journeyManager.skypieaAscent==="ascending"?streamPhase(journeyManager.skypieaAscentProgress):-1);
    if (mat.uniforms.uShipPos?.value) {
      mat.uniforms.uShipPos.value.set(
        journeyManager.shipPosition.x,
        journeyManager.shipPosition.y,
        journeyManager.shipPosition.z
      );
    }
    if (mat.uniforms.uShipDir?.value) {
      mat.uniforms.uShipDir.value.set(
        journeyManager.shipDirection.x,
        journeyManager.shipDirection.y
      );
    }
    if (mat.uniforms.uShipActive) {
      const shipVisible =
        isPhaseAtLeast(phaseInfoRef.current.phase, WorldPhase.OCEAN) ||
        journeyManager.phase === JourneyPhase.ASSEMBLY ||
        journeyManager.phase === JourneyPhase.MAIN_MENU ||
        journeyManager.phase === JourneyPhase.DEPARTURE ||
        journeyManager.phase === JourneyPhase.ENTERING_MIST ||
        journeyManager.phase === JourneyPhase.LEAVING_MIST ||
        journeyManager.phase === JourneyPhase.EXPLORING ||
        journeyManager.phase === JourneyPhase.DESTINATION_ENCOUNTER;
      const returning=journeyManager.skypieaAscent==="descending";
      const age=returnTime(journeyManager.skypieaAscentProgress)-TOUCHDOWN;
      mat.uniforms.uLanding.value=returning?age:-1;
      const swap=journeyManager.skypieaAscent==="swapping";
      const merry=(swap && journeyManager.skypieaAscentProgress>=.5) || journeyManager.skypieaAscent==="ascending";
      const targetActive = !merry && shipVisible && journeyManager.burstLift<1 && (!returning || age>=0) ? 1.0 : 0.0;
      mat.uniforms.uShipActive.value = merry ? 0 : THREE.MathUtils.damp(
        mat.uniforms.uShipActive.value,
        targetActive,
        3.5,
        dt
      );
    }

    // Pause wave simulation while Prologue completely obscures the sea
    if (journeyManager.phase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95) {
      return;
    }

    const sailingSpeed = Math.abs(journeyManager.sailingVelocity || 0);
    const trail: THREE.Vector3[] = mat.uniforms.uTrail.value;
    const bounds: THREE.Vector4 = mat.uniforms.uBounds.value;
    let count = mat.uniforms.uTrailCount.value as number;
    for (let i=0; i<count; i++) trail[i].z += delta;
    while (count && trail[count-1].z >= 4) count--;
    const pos = journeyManager.shipPosition;
    const dir = journeyManager.shipDirection;
    const sx = pos.x - dir.x * 9;
    const sz = pos.z - dir.y * 9;
    // Do not connect discontinuities on menu return, teleport or resume.
    if (journeyManager.burstLift>1 || journeyManager.phase !== JourneyPhase.EXPLORING ||
        (count && Math.hypot(sx-trail[0].x, sz-trail[0].y) > 160)) count = 0;
    if (journeyManager.burstLift<=1 && journeyManager.phase === JourneyPhase.EXPLORING && sailingSpeed > .5) {
      if (!count || count === 1 || trail[1].z >= .12 || Math.hypot(sx-trail[1].x,sz-trail[1].y)>7) {
        count = Math.min(count+1,32);
        for (let i=count-1; i>0; i--) trail[i].copy(trail[i-1]);
        if (count>1) trail[1].z = delta;
      }
      // Preserve the travelled arc when a fast scroll covers a lot of sea.
      trail[0].set(sx,sz,0);
    }
    bounds.set(Infinity,Infinity,-Infinity,-Infinity);
    for (let i=0; i<count; i++) {
      const {x,y} = trail[i];
      bounds.x = Math.min(bounds.x,x-20);
      bounds.y = Math.min(bounds.y,y-20);
      bounds.z = Math.max(bounds.z,x+20);
      bounds.w = Math.max(bounds.w,y+20);
    }
    mat.uniforms.uTrailCount.value = count;
    const motionFactor = reducedMotion ? 0.3 : 1.0;
    const waveFlowSpeed = (0.18 + Math.min(sailingSpeed * 0.06, 0.32)) * motionFactor;
    if (mat.uniforms.uSeaTime) mat.uniforms.uSeaTime.value = clock.elapsedTime * motionFactor;
    mat.uniforms.time.value += dt * waveFlowSpeed;

    const { phase, phaseProgress } = phaseInfoRef.current;
    const speed = Math.abs(velocityRef.current) + Math.min(sailingSpeed * 0.04, 0.5);
    const shouldBeVisible = isPhaseAtLeast(phase, WorldPhase.BREAKTHROUGH);

    let targetAlpha = 0;
    if (isFreeRoam) {
      targetAlpha = 1;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      targetAlpha = phaseProgress;
    } else if (shouldBeVisible) {
      targetAlpha = 1;
    }

    oceanAlphaRef.current = THREE.MathUtils.damp(oceanAlphaRef.current, targetAlpha, 5.0, dt);

    const isVis = oceanAlphaRef.current > 0.02;
    water.visible = isVis;
    if (!isVis) return;

    mat.transparent = oceanAlphaRef.current < 0.99;
    mat.uniforms.alpha.value = oceanAlphaRef.current;

    // Subtle crisp distortion at rest so reflected title reads sharply; richer wake ripples when sailing
    const baseDistortion = 1.2;
    const velocityBoost = Math.min(speed * 3.5, 2.2);
    mat.uniforms.distortionScale.value = THREE.MathUtils.damp(
      mat.uniforms.distortionScale.value,
      baseDistortion + velocityBoost,
      3.5,
      dt
    );

    mat.uniforms.size.value = THREE.MathUtils.damp(
      mat.uniforms.size.value,
      THREE.MathUtils.lerp(0.25, 1.05, oceanAlphaRef.current),
      5.0,
      dt
    );
  });

  if (locked.isLite) {
    return (
      <LiteOcean
        phaseInfoRef={phaseInfoRef}
        waterNormals={waterNormals}
        reducedMotion={reducedMotion}
      />
    );
  }

  return <group ref={groupRef} />;
}
