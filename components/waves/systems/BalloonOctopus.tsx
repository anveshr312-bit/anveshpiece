"use client";
import { assetPath } from "@/lib/assetPath";

import { useEffect, useMemo } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { warmActor } from "./WarmActor";
import { journeyManager, useSkypieaAscent } from "./JourneyManager";

import { AirFlight, makeExhaust, makeWhip } from "./AirFlight";
import { glassContact } from "./GlassContact";
import { makeLens } from "./BalloonLens";
import { audioManager } from "@/lib/audio/AudioManager";
import { HIT_TIME, CLEAR, UNWRAP, TOUCHDOWN, returnTime, CLOUD_EXIT } from "./SkyReturn";

const url=assetPath("/models/balloon-octopus-v2.glb");
const configure=(loader:GLTFLoader)=>{loader.setMeshoptDecoder(MeshoptDecoder);};
export const preloadOctopus=()=>useLoader.preload(GLTFLoader,url,configure);
const ease=T.MathUtils.smoothstep;

// The authored clip starts full, vents at 1–2 s and refills from 3–7 s.
function clipTime(sec:number){
  if(sec<CLEAR)return 4.05+2.72*ease(sec,-CLOUD_EXIT,.95);
  return .58+1.76*ease(sec,CLEAR,CLEAR+2.08)+.63*ease(sec,CLEAR+2.08,CLEAR+4);
}

// Pivot each entire arm, including the suction cups, around its socket. These
// lengths are the resting extents of the three mirrored pairs in the GLB.
function rigCradle(root:T.Group){
  const spans=[1.85,1.77,1.69];
  const socket=new T.Vector3(),offset=new T.Vector3();
  const pairs=root.children.filter(o=>o.name.includes("cradle")).map(o=>{
    const id=Number(o.name.slice(4,6))-3;
    const side=id<3?1:-1;
    const pair=id%3;
    const joint=new T.Vector3(side*.16,-.14,(1-pair)*.14);
    return {o,side,pair,joint,base:o.position.clone(),size:o.scale.clone()};
  });
  return (sec:number,reach:number,free:number)=>{
    for(const {o,side,pair,joint,base,size} of pairs){
      const start=UNWRAP+pair*.16;
      const closeAt=-CLOUD_EXIT+.09+pair*.16;
      const open=.53*(1-ease(sec,closeAt,closeAt+.84))+ease(sec,start,start+.54);
      const curl=(1-free)*(.68*open+.11*Math.sin(open*Math.PI));
      const stretch=T.MathUtils.lerp((reach-.14)/(spans[pair]-.14),1,open);
      const width=T.MathUtils.lerp(pair===1?.79:.94,1,open);
      o.scale.copy(size).multiply(offset.set(width,stretch,1));
      o.rotation.set((pair-1)*curl*.24,0,side*curl);
      socket.copy(base).sub(joint).multiply(offset).applyQuaternion(o.quaternion);
      o.position.copy(joint).add(socket);
    }
  };
}

export function BalloonOctopus({merry,passenger}:{
  merry:{current:T.Group|null};passenger:{current:T.Group|null};
}){
  const {scene:source,animations}=useLoader(GLTFLoader,url,configure);
  const {actor,mixer,arms,eyes}=useMemo(()=>{
    const actor=source.clone(true);
    const mixer=new T.AnimationMixer(actor);
    const arms:T.Mesh[]=[];
    actor.traverse(obj=>{
      if(obj instanceof T.Mesh && obj.morphTargetDictionary?.Gather!==undefined)arms.push(obj);
    });
    const eyes=actor.children.filter(o=>/^(Eye|Glint|Pupil|Liner|Orbital)/.test(o.name))
      .map(o=>({o,base:o.scale.clone(),pos:o.position.clone(),pupil:/^(Pupil|Glint)/.test(o.name)}));
    return {actor,mixer,arms,eyes};
  },[source]);
  const authored=useMemo(()=>arms.map(arm=>arm.morphTargetInfluences!.slice()),[arms]);
  const cradle=useMemo(()=>rigCradle(actor),[actor]);
  const turn=useMemo(()=>new T.Quaternion(),[]);
  const glContext=useThree(state=>state.gl);
  const mainCamera=useThree(state=>state.camera);
  const focus=useMemo(makeLens,[]);
  const cups=useMemo(()=>glassContact(actor,focus.close),[actor,focus]);
  const dynamics=useMemo(()=>({
    flight:new AirFlight(), plume:makeExhaust(focus.close), whip:makeWhip(actor),
    velocity:new T.Vector3(), previous:new T.Vector3(), lastFrame:-1,
    ndc:new T.Vector3(), lastNdc:new T.Vector3(), trail:new T.Vector2(),
    hit:false, voice:undefined as ReturnType<typeof audioManager.balloonVoice>
  }),[actor,focus]);
  const point=useMemo(()=>new T.Vector3(),[]);
  useEffect(()=>{
    mixer.clipAction(animations[0]).play();
    focus.close.add(actor);
    passenger.current=actor;
    const restore=focus.prepare(glContext,mainCamera);
    return ()=>{restore();dynamics.voice?.dispose();dynamics.plume.dispose();passenger.current=null;actor.removeFromParent();cups.dispose();focus.dispose();mixer.stopAllAction();mixer.uncacheRoot(actor);};
  },[actor,animations,cups,focus,mixer,glContext,mainCamera,passenger,dynamics]);

  const skyPhase = useSkypieaAscent();
  useEffect(() => {
    if (skyPhase !== "island") return;
    // Already downloaded for the entrance. Use the actual lens lighting.
    audioManager.prepareDescent();
    let cancelled = false;
    void warmActor(glContext, actor, focus.close, () => cancelled)
      .then(()=>{if(!cancelled)focus.warmImpact(glContext,mainCamera);})
      .catch(error => console.warn("Lens warm-up fell back to first draw", error));
    return () => { cancelled = true; };
  }, [skyPhase, glContext, actor, focus, mainCamera]);

  // Flight and impact share the descent clock.
  useFrame(({gl,camera,scene,clock})=>{
    const phase=journeyManager.skypieaAscent;
    const obj=actor;
    // WhiteSea owns the shot until the user boards. No idle morph accumulation.
    if(phase!=="descending")return;
    const sec=returnTime(journeyManager.skypieaAscentProgress);
    const onCloud=sec<0;
    const cam=camera as T.PerspectiveCamera;
    const {flight,velocity,whip,plume,previous,trail,ndc,lastNdc}=dynamics;
    const age=sec-CLEAR;
    const elapsed=sec-HIT_TIME;
    if(elapsed>2.81){gl.render(scene,camera);return;}
    const dt=dynamics.lastFrame<0 ? 0 : Math.max(0,Math.min(.08,age-dynamics.lastFrame));
    dynamics.lastFrame=age;
    const stopped=elapsed>=0 && elapsed<3/60;
    const release=Math.max(0,elapsed-3/60);
    const poseTime=elapsed<0 ? sec : HIT_TIME+release;
    const t=poseTime-CLEAR;
    const breath=ease(age,-.08,.19)*(1-ease(age,.29,.49));
    const launch=ease(age,.29,.71);
    const load=Math.sin(Math.PI*ease(sec,1.5,2.5));
    const fill=ease(sec,-CLOUD_EXIT,.95);
    const rush=T.MathUtils.clamp((age-2)/.48,0,1);
    const approach=rush*rush;
    const arc=launch*(1-ease(age,2,2.42));
    const scale=(1+.095*breath)*(9.45+1.05*fill)*(1-.51*ease(age,.21,1.89))*(1-.29*arc);
    const portrait=1-ease(cam.aspect,.5,1.2);
    const peel=T.MathUtils.clamp((release-.65)/1.77,0,1);
    const pressure=elapsed<0 ? 0 : 1-.55*ease(release,.08,.26)-.45*ease(release,.74,1.4);
    flight.advance(Math.min(age,2));
    whip.resetPose();
    arms.forEach((arm,i)=>{
      const base=authored[i], weights=arm.morphTargetInfluences!;
      for(let j=0;j<base.length;j++)weights[j]=base[j];
    });
    mixer.setTime(clipTime(poseTime));
    arms.forEach((arm,i)=>{
      const dict=arm.morphTargetDictionary!,weights=arm.morphTargetInfluences!;
      for(let j=0;j<weights.length;j++)authored[i][j]=weights[j];
      if(arm.name.includes("cradle")){
        for(let j=0;j<weights.length;j++)weights[j]*=launch;
      }else weights[dict.Gather]*=1-.62*launch;
      const trailing=t*8-i*.9;
      for(let k=1;k<=4;k++){
        const j=dict["Ripple "+k];
        if(j!==undefined)weights[j]+=(.035+.17*launch)*Math.sin(trailing-k*1.35);
      }
    });
    // Let the face register before a single embarrassed blink.
    const blink=.83*Math.exp(-(((sec-1.67)/.081)**2))+.97*Math.exp(-(((release-.48)/.069)**2));
    const wince=elapsed<0?0:1-ease(release,.02,.2);
    const glance=ease(release,.53,.7)*(1-ease(release,.89,1.2));
    for(const {o,base,pos,pupil} of eyes){
      o.scale.y=base.y*(1-blink)*(1+.32*breath-.56*wince);
      o.scale.x=base.x*(1+.2*wince+.1*breath);
      o.position.y=pos.y*(1-blink)-(pupil ? .021*(1-launch):0);
      if(pupil)o.position.x=pos.x+.018*glance+.021*arc*Math.sin(t*13)-Math.sign(pos.x)*.029*rush;
    }
    const slack=ease(sec,TOUCHDOWN,UNWRAP);
    const rise=ease(sec,UNWRAP+.57,CLEAR+.18);
    const clearance=10*ease(sec,CLEAR-.13,CLEAR+.34);
    const lift=17.8+1.12*breath+2.6*fill+1.15*load-1.6*slack+6*rise+clearance;
    const vertical=scale*(1+.085*breath+.06*load-.06*slack*(1-launch));
    cradle(sec,(lift+.36)/vertical,ease(sec,CLEAR+.27,CLEAR+.79));
    if(onCloud){
      // WhiteSea renders the very same actor under the ship's transform.
      const unfold=ease(sec,-CLOUD_EXIT,-CLOUD_EXIT+.96);
      obj.position.set(0,T.MathUtils.lerp(1.18,lift/5.31,unfold),-.16*(1-unfold));
      obj.rotation.set(0,Math.PI,0);
      const breath=1+.016*Math.sin(clock.elapsedTime*2)*(1-fill);
      obj.scale.set(scale*breath/5.31,vertical/5.31,scale*breath/5.31).multiplyScalar(unfold);
      return;
    }
    focus.prime(gl.domElement);
    if(obj.parent!==focus.close)focus.close.add(obj);
    const hull=merry.current;
    if(!hull){gl.render(scene,cam);return;}
    const p=flight.position;
    const contact=4.8*Math.max(1,1.21/cam.aspect);
    const recoil=.82*ease(release,.06,.32);
    // Two short slips, each followed by a hold before gravity wins.
    const slip=.118*ease(release,.68,.86)+.185*ease(release,1.14,1.38);
    const drop=ease(release,1.53,2.46);
    // Carry the last jet's tangent into a pressurized dash. The screen
    // position and velocity both match the free flight at the join.
    const carry=.48*rush*(1-rush)**3;
    const distance=T.MathUtils.lerp(p.z,contact,approach)+carry*flight.velocity.z+recoil+10*drop*drop;
    const half=distance*Math.tan(cam.fov*Math.PI/360);
    const x=(p.x*(1-approach)+carry*flight.velocity.x)*(1-.52*portrait)+.13*peel;
    // Sticky at first, then gravity pulls the whole mantle past the bottom edge.
    const slide=.052*peel+slip+1.53*drop+3.4*drop**3;
    const y=T.MathUtils.lerp(p.y*.67,.075,approach)+.67*carry*flight.velocity.y;
    point.set(x*half*cam.aspect,y*half-slide*scale,-distance)
      .applyQuaternion(cam.quaternion).add(cam.position);
    obj.position.set(0,lift,0).applyQuaternion(hull.quaternion).add(hull.position);
    obj.position.lerp(point,launch);
    obj.quaternion.copy(hull.quaternion);
    obj.rotateY(Math.PI);
    turn.copy(cam.quaternion);
    obj.quaternion.slerp(turn,launch);
    const tumble=2*Math.PI*ease(t,.73,1.48);
    obj.rotateZ(tumble-arc*Math.atan2(flight.velocity.x,1.7+flight.velocity.y*.16)-.16*slip-.44*drop);
    obj.rotateX(arc*.33*Math.sin(13*t)+.19*drop);
    obj.rotateY(.67*arc*Math.cos(11*t));
    obj.scale.set(scale*(1+.38*pressure),vertical*(1-.32*pressure+.13*Math.sin(peel*Math.PI)),
      scale*(1-.63*pressure));
    obj.updateMatrixWorld(true);
    cam.updateMatrixWorld();
    ndc.copy(obj.position).project(cam);
    if(dt>0 && age>0){
      velocity.subVectors(obj.position,previous).divideScalar(dt);
      trail.set(ndc.x-lastNdc.x,ndc.y-lastNdc.y).multiplyScalar(.0045/dt).clampLength(0,.059);
    }else{velocity.setScalar(0);trail.set(0,0);}
    previous.copy(obj.position);
    lastNdc.copy(ndc);
    if(elapsed>=0)trail.set(0,0);
    if(age>.22){
      if(!dynamics.voice && elapsed<0)dynamics.voice=audioManager.balloonVoice();
      dynamics.voice?.update(velocity.length(),-elapsed);
      whip.apply(velocity,stopped?0:dt,arc);
      if(elapsed>=0 && !dynamics.hit){
        dynamics.hit=true;
        focus.hit();
      }
    }
    plume.update(obj,velocity,stopped?0:dt,age,age>.29 && elapsed<0);
    cups.update(cam,elapsed,slide);
    focus.render(gl,cam,scene,trail,-elapsed,slide);
  },1);
  return null;
}
