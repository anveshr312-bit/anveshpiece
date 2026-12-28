"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { swellGLSL, oceanGrid } from "./Swell";
import { ports, coasts } from "./WorldTrajectory";
import { Water } from "three-stdlib";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";
import { journeyManager, JourneyPhase } from "./JourneyManager";

import { daylight } from "./EnvironmentController";

// Patch Three.js Water shader once per Water instance for rich maritime color depth,
// clean Fresnel, title reflection contrast preservation, and hull/wake contact ripples.
function patchMaritimeWaterShader(water: Water) {
  const mat = water.material as THREE.ShaderMaterial;

  const reef=ports.find(port=>port.id==="fishman-island")!;
  mat.uniforms.sunDirection = daylight.direction;
  mat.uniforms.uSunset = daylight.sunset;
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
  mat.uniforms.uSeaTime = { value: 0 };
  mat.vertexShader = swellGLSL + vertex
    .replace("mirrorCoord = modelMatrix * vec4( position, 1.0 );", `
      mirrorCoord = modelMatrix * vec4( position, 1.0 );
      vec2 origin = mirrorCoord.xz;
      vec3 shift = vec3(0.);
      vec2 slope = vec2(0.);
      applySwell(origin, shift, slope);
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

    vec2 distortion = surfaceNormal.xz * ( 0.001 + 1.0 / distance ) * distortionScale;
    // Break up distant mirror silhouettes without blurring the menu lettering.
    float atSea = smoothstep(100.,210.,length(cameraPosition.xz-vec2(0.,-90.)));
    distortion += atSea * smoothstep(75.,280.,distance)
      * (noise.xy*vec2(.018,.064) + vSlope*vec2(.048,.17));
    vec3 reflectionSample = vec3( texture2D( mirrorSampler, mirrorCoord.xy / mirrorCoord.w + distortion ) );

    float theta = clamp(dot(eyeDirection, surfaceNormal), 0.0, 1.0);
    float rf0 = 0.035;
    float fresnel = rf0 + ( 1.0 - rf0 ) * pow( ( 1.0 - theta ), 4.2 );
    float skyReflectance = clamp(fresnel * 0.48, 0.035, 0.36);

    // Two independently moving scales break up the cel bands at the crests.
    vec2 seaUV = worldPosition.xz;
    float fleck = texture2D(normalSampler, seaUV * .014 + vec2(.05,-.03)*time).x
                + texture2D(normalSampler, seaUV.yx * .043 - vec2(.09,.04)*time).y - 1.;
    float band = vHeight + .28 * fleck;
    vec3 trough = vec3(.006,.056,.22);
    vec3 lagoon = vec3(.006,.205,.45);
    vec3 crest = vec3(.013,.58,.58);
    vec3 foamWhite = vec3(.78,.98,1.);
    vec3 bodyColor = mix(trough,lagoon,smoothstep(-1.3,.12,band));
    bodyColor = mix(bodyColor,crest,smoothstep(.25,.98,band)*.74);
    float lip = vHeight + .75*fleck;
    float harbor = 1. - smoothstep(110.,190.,length(seaUV - vec2(0.,-216.)));
    bodyColor = mix(bodyColor,vec3(.008,.106,.25),harbor*.53);
    float cap = (1.-.94*harbor) * smoothstep(1.04,1.21,lip)
      * (.24+.65*smoothstep(-.04,.14,fleck+noise.y*.35)) * detailFade;
    // Refracted light over shallow sand. Sample only within the local cove.
    vec2 coast = seaUV-uCoast.xy;
    float shore = length(coast)-uCoast.z;
    shore += 1.25*sin(coast.x*.26+cos(coast.y*.31))+.78*cos(coast.y*.45+coast.x*.2);
    float shallow = 1.-smoothstep(2.,40.,shore);
    float breaker = 0.;
    if(shallow>0.) {
      vec2 bed = coast + 1.7*surfaceNormal.xz + .4*swell;
      // Warp the wave fronts in different directions to avoid a tiled interference grid.
      bed += 2.1*sin(bed.yx*.37 + sin(bed*.53 + time*.41)) + noise.xy*1.8;
      float shelf = smoothstep(-1.2,1.1, sin(bed.y*.38)+cos(bed.x*.19+bed.y*.15)+fleck);
      vec2 ripples=bed*.61+sin(bed.yx*.93+time);
      float lace = abs(sin(ripples.x+time*.5)+cos(ripples.y-time*.42)
                       +.68*sin(dot(ripples,vec2(.6,-1.1))));
      // Dark reef heads appear between sand bars as the surface refracts.
      float rock = smoothstep(.58,.86,sin(.45*bed.x)*cos(.49*bed.y)+.33*fleck);
      vec3 sand = mix(vec3(.006,.37,.44),vec3(.078,.68,.56),shelf);
      sand = mix(sand,vec3(.014,.19,.23),rock*(1.-.55*shelf));
      sand += vec3(.17,.32,.24)*(1.-smoothstep(.022,.19,lace)) * (.28+.72*shelf);
      bodyColor = mix(bodyColor,sand,shallow*.84);
      float tide = shore + vHeight*1.45 + fleck*3.8 + .72*sin(time*2.7+coast.x*.65);
      breaker = (1.-smoothstep(.24,1.6,abs(tide-1.2))) * (.5+.5*shelf)
        + (1.-smoothstep(.08,.45,abs(tide-4.1))) * .43 * shelf;
    }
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
      float width = 2.8 + age * 2.7;
      float bubbles = fleck*.68 + noise.g*.49 + .12*sin(age*12.+time*3.);
      float edge = sqrt(nearest)/width + bubbles;
      float froth = smoothstep(.28,.82,edge)*(1.-smoothstep(.84,1.08,edge));
      float churn = smoothstep(.0,.34,bubbles+.12*(1.-age*.25));
      wakeFoam = (1.-smoothstep(.1,4.,age)) * uShipActive *
        (.72*froth + (1.-smoothstep(.56,.97,edge))*(.11+.53*churn));
    }
    vec3 waterBody = bodyColor + diffuseLight * vec3(0.04, 0.10, 0.16);
    waterBody *= 1.0 - 0.68 * uShipActive * (1.0 - smoothstep(1.04, 1.52, hullEllip));
    waterBody = mix(waterBody, foamWhite, clamp(wakeFoam + hullRim * .74
      + breaker + cap, 0., .92));
    float glitter = pow(max(dot(reflect(-normalize(sunDirection),surfaceNormal),eyeDirection),0.),180.);
    waterBody *= mix(vec3(1.),vec3(.95,.68,.78),uSunset);
    waterBody += mix(vec3(1.,.84,.55),vec3(1.,.51,.13),uSunset)
      * (glitter*.65 + uSunset*step(.31,glitter+fleck*.32)*.68);


    // Preserve bright reflected artwork (ANVESH title & sunny sails) clearly above sky background
    float reflLuma = dot(reflectionSample, vec3(0.299, 0.587, 0.114));
    // Fine strokes lose luminance when downsampled into smaller mirror targets.
    float brightFeature = smoothstep(.26, .73, reflLuma);
    float artwork = harbor * brightFeature * (1.-atSea);
    float finalReflectance = mix(skyReflectance * (1.-.58*shallow), .94, artwork);
    finalReflectance *= 1.-.91*smoothstep(165.,340.,distance)*(1.-artwork);
    finalReflectance *= 1.-.72*max(wakeFoam,breaker)*(1.-artwork);

    vec3 reflectedColor = reflectionSample * (1. + .24*artwork) + specularLight * mix(0.22, 0.08, brightFeature);
    vec3 albedo = mix(waterBody * getShadowMask(), reflectedColor, finalReflectance);
    // A narrow, broken path follows the light in world space across the swells.
    vec2 toSun = normalize(sunDirection.xz);
    float line = dot(-eyeDirection.xz,toSun);
    float path = smoothstep(.968,1.,line + .025*fleck);
    float sparks = smoothstep(.10,.26,fleck + noise.x*.36 + vSlope.y);
    albedo += vec3(1.,.62,.21)*path*uSunset*(.12+1.6*sparks);
    // Refract the eye ray at the surface and solve the underwater sphere intersection.
    if (length(seaUV-uReef)<62.) {
      vec3 ray = refract(-eyeDirection,normalize(vec3(surfaceNormal.x*.24,1.,surfaceNormal.z*.24)),.75);
      vec3 center = vec3(uReef.x,-30.,uReef.y) - worldPosition.xyz;
      float r = length(center - dot(center,ray)*ray)/25.;
      float rim = 1.-smoothstep(.0,.09,abs(r-.97));
      float pearl = 1.-smoothstep(.96,1.,r);
      albedo = mix(albedo,vec3(.14,.91,.89),pearl*(.48+.16*sin(25.*r-time)));
      albedo += vec3(.38,1.,.95)*rim;
    }
    albedo = mix(albedo, uHorizon, smoothstep(235.,770.,distance));`;

  mat.fragmentShader = rippled.replace(lighting, maritimeLightingBlock);
  mat.needsUpdate = true;
}

export function OceanSystem({
  isFreeRoam,
  phaseInfoRef,
  velocityRef,
  waterResolution = 256,
  anisotropy = 4,
  reducedMotion = false,
}: {
  isFreeRoam: boolean;
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  velocityRef: MutableRefObject<number>;
  descentDistanceRef?: MutableRefObject<number>;
  waterResolution?: number;
  anisotropy?: number;
  reducedMotion?: boolean;
}) {
  const { scene } = useThree();
  const portrait = useThree(state=>state.size.height>state.size.width);
  const groupRef = useRef<THREE.Group>(null);
  const waterRef = useRef<Water | null>(null);
  const oceanAlphaRef = useRef(0);

  // Load optimized seamless water normal map once
  const waterNormals = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(
      "/images/optimized/waternormals-v1.webp",
      () => {
        journeyManager.setOceanReady(true);
      },
      undefined,
      () => {
        journeyManager.setOceanReady(true);
      }
    );
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    return tex;
  }, [anisotropy]);

  useEffect(() => {
    return () => {
      waterNormals.dispose();
    };
  }, [waterNormals]);

  const geometry = useMemo(() => oceanGrid(waterResolution >= 512 ? 160 : 96), [waterResolution]);
  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Construct Water imperatively ONLY when resolution changes; cleanly dispose previous renderTarget/material
  useEffect(() => {
    const host = groupRef.current;
    if (!host) return;

    const water = new Water(geometry, {
      // Reserve enough horizontal samples to separate the six cloud letters.
      textureWidth: Math.max(256, waterResolution),
      textureHeight: portrait ? Math.max(384,waterResolution) : waterResolution,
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

    patchMaritimeWaterShader(water);

    // Guard reflection render pass when ocean is invisible OR fully obscured behind Prologue mist
    const origOnBeforeRender = water.onBeforeRender;
    let cachedTitleMesh: THREE.Object3D | undefined;
    water.onBeforeRender = function (renderer, sc, cam, geo, mat, grp) {
      if (
        oceanAlphaRef.current <= 0.02 ||
        (journeyManager.phase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95)
      ) {
        return;
      }
      if (!cachedTitleMesh) {
        cachedTitleMesh = sc.getObjectByName("ReflectionTitleMesh");
      }
      const shouldReflect = Boolean(cachedTitleMesh?.userData?.shouldReflect);
      if (cachedTitleMesh && shouldReflect) {
        cachedTitleMesh.visible = true;
      }
      try {
        origOnBeforeRender.call(this, renderer, sc, cam, geo, mat, grp);
      } finally {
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
  }, [geometry, waterNormals, waterResolution, scene, portrait]);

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
      const targetActive = shipVisible && journeyManager.burstLift<1 ? 1.0 : 0.0;
      mat.uniforms.uShipActive.value = THREE.MathUtils.damp(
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
      if (!count || count === 1 || trail[1].z >= .12) {
        count = Math.min(count+1,32);
        for (let i=count-1; i>0; i--) trail[i].copy(trail[i-1]);
        if (count>1) trail[1].z = delta;
      }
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

  return <group ref={groupRef} />;
}
