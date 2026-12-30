import { useEffect, useMemo, useRef } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { journeyManager } from "./JourneyManager";
import { graphicsQuality } from "./GraphicsQuality";

let islandRequest: Promise<void> | undefined;
let islandSource:T.Group | undefined;

export function preloadSkyIsland(){
  if(islandRequest)return;
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  islandRequest=loader.loadAsync("/models/ports/skypiea-realistic.glb").then(({scene})=>{
    islandSource=scene;
  }).catch((error)=>{
    islandRequest=undefined;
    console.warn("Skypiea model unavailable, using the procedural island",error);
  });
}

// Work in the Merry's native units. The bow points down +Z, the mast is at z=.277.
const smooth = T.MathUtils.smoothstep;
const skyFragment = `
varying vec3 ray;
uniform float t;
uniform vec3 sun;
float hash(vec2 p) {
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  vec3 d=normalize(ray);
  float h=max(d.y,0.);
  float r=length(sun-d);
  vec3 col=mix(vec3(1.,.85,.64),vec3(.095,.45,.83),smoothstep(-.04,.49,h));
  vec2 p=3. * d.xz/(h+.17)+vec2(.035*t,0.);
  float n=.53*noise(p)+.27*noise(p*2.35)+.14*noise(p*5.)+.06*noise(p*11.);
  col=mix(col,mix(vec3(.46,.57,.72),vec3(1.,.94,.81),smoothstep(.46,.75,n)),
          smoothstep(.44,.68,n)*smoothstep(.01,.16,h));
  col+=vec3(1.,.61,.21)*(.68*exp(-4.*r)+1.5*exp(-22.*r));
  col+=vec3(1.,1.,.84)*(1.-smoothstep(.032,.036,r));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

// A continuous cloud field advected towards the stern. The same coordinates
// drive the surface displacement and the translucent strands above it.
const field = `
uniform float t;
uniform vec3 boat;
uniform sampler2D turbulence;
varying vec3 world;
varying vec4 flow;
float f(vec2 p){return texture2D(turbulence,p/128.).r;}
vec4 current(vec2 point){
  vec2 p=(point-boat.xy)/boat.z;
  float aft=1.55-p.y;
  float split=smoothstep(0.,1.8,aft)*(1.-smoothstep(3.,12.,aft));
  float width=.73+.17*max(0.,aft);
  vec2 uv=point+vec2(0.,t*2.75);
  float bend=.63*sin(uv.y*.55+point.x*.6)+.83*(f(uv*.52)-.5);
  float edge=abs(p.x+.12*bend)-width;
  float lip=exp(-edge*edge*4.)*split;
  float hollow=(1.-smoothstep(-.62,.06,edge))*split;
  uv.x+=bend*.63-.66*split*(2.*smoothstep(-.85,.85,p.x)-1.);
  uv*=vec2(1.16,.41);
  float n=.50*f(uv)+.27*f(uv*2.15)+.16*f(uv*4.6)+.07*f(uv*9.);
  return vec4(uv,n,lip*.36-hollow*.42);
}`;

function streamSea(low:boolean,time:{value:number},random:()=>number){
  const data=Uint8Array.from({length:128*128},()=>random()*256);
  const texture=new T.DataTexture(data,128,128,T.RedFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const boat={value:new T.Vector3(0,0,1)};
  const group=new T.Group();
  const grid=new T.PlaneGeometry(1,1,low?122:186,low?110:160);
  // Concentrate vertices near the hull and stretch the edges to the horizon.
  const pos=grid.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)*2,y=pos.getY(i)*2;
    pos.setXYZ(i,x*(9+52*x**4),0,-y*(11+57*y**4));
  }
  grid.computeBoundingSphere();
  for(let j=0;j<=(low?1:2);j++){
    const layer=new T.Mesh(grid,new T.ShaderMaterial({
      uniforms:{t:time,boat,turbulence:{value:texture},layer:{value:j}},
      transparent:j>0,depthWrite:j===0,side:T.FrontSide,
      vertexShader:field+`
        uniform float layer;
        void main(){
          world=position+vec3(boat.x,0.,boat.y);
          flow=current(world.xz);
          float nearHull=1.-smoothstep(2.,8.,length(world.xz-boat.xy));
          world.y=.105+(flow.z-.5)*(.98-.39*nearHull)+flow.w*boat.z*.79;
          world.y+=layer*(.097+.17*flow.z)*boat.z;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:field+`
        uniform float layer;
        void main(){
          vec2 p=flow.xy;
          p.y+=t*.18*layer;
          p.x+=.13*f(p*5.)+.09*sin(2.*p.y+t*.37);
          float curls=f(p*vec2(11.,3.));
          float strand=.54*f(p*vec2(5.,1.8))+.27*curls+.19*f(p*vec2(24.,6.));
          float billow=f(p*vec2(3.,5.)+strand*.7);
          strand=mix(strand,billow,.29);
          float fine=f(p*vec2(9.,11.)+vec2(strand,curls));
          float light=flow.z+.32*(strand-.5)+.125*(fine-.5)+.43*flow.w;
          vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
          float facing=dot(normal,normalize(vec3(.83,.6,-.2)));
          light+=.042*facing+.08*(billow-.5);
          vec3 color=mix(vec3(.074,.18,.32),vec3(.44,.60,.78),smoothstep(.24,.69,light));
          color=mix(color,vec3(1.,.86,.61),smoothstep(.51,.83,light));
          float dist=distance(cameraPosition,world);
          color=mix(color,vec3(.90,.82,.71),smoothstep(10.,45.,dist));
          float alpha=1.;
          if(layer>.5){
            alpha=smoothstep(.32,.82,strand+.25*flow.w+.3*(flow.z-.5))*(.65-.095*layer)*smoothstep(1.2,3.2,dist);
            color=mix(color,vec3(1.,.97,.9),.36);
          }
          gl_FragColor=vec4(color,alpha);
          #include <colorspace_fragment>
        }`
    }));
    layer.renderOrder=j;
    group.add(layer);
  }
  return {group,boat,texture};
}

// A soft, internally shaded cluster shared by all the cloud banks.
function cloudTexture(random:()=>number, size:number) {
  // Build a relief map from overlapping lobes at three scales. Compute light
  // and self-shadow once, then move the banks independently in world space.
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d")!;
  const img=ctx.createImageData(size,size);
  const height=new Float32Array(size*size);
  function billow(x:number,y:number,r:number,z:number,level:number){
    for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(size-1,y+r);j++){
      const span=Math.sqrt(Math.max(0,r*r-(j-y)**2));
      for(let i=Math.max(0,Math.ceil(x-span));i<=Math.min(size-1,x+span);i++){
        const k=j*size+i;
        const surface=z+Math.sqrt(Math.max(0,span*span-(i-x)**2));
        const blend=Math.max(0,.38*r-Math.abs(height[k]-surface));
        height[k]=Math.max(height[k],surface)+blend*blend/(1.52*r);
      }
    }
    if(level>0)for(let i=0;i<9;i++){
      const angle=random()*Math.PI*2, d=r*(.35+.58*random());
      billow(x+d*Math.cos(angle),y+d*Math.sin(angle),r*(.23+.25*random()),
        z+.83*Math.sqrt(r*r-d*d),level-1);
    }
  }
  for(let j=0;j<8;j++){
    const a=j*2.4;
    billow(size*(.5+.17*Math.cos(a)),size*(.5+.105*Math.sin(a)),size*(.13+.084*random()),0,3);
  }
  const at=(x:number,y:number)=>height[Math.max(0,Math.min(size-1,y))*size+Math.max(0,Math.min(size-1,x))];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,h=height[i];
    if(!h)continue;
    let shade=0, slope=0;
    for(let d=1;d<size*.28;d*=2){
      const ahead=at(x-d,y-d);
      shade=Math.max(shade,(ahead-h)/d);
      slope+=(at(x+d,y+d)-ahead)/(2*d);
    }
    const v=y/size;
    const light=smooth(.398+slope*.045-shade*.115+(.5-v)*1.05,-.26,1.22);
    const silver=(1-smooth(h/size,.01,.12))*light*(1-v);
    const edge=Math.min(x,y,size-x,size-y)/size;
    img.data[i*4]=65+207*light+55*silver;
    img.data[i*4+1]=115+125*light+45*silver;
    img.data[i*4+2]=156+52*light+38*silver;
    img.data[i*4+3]=255*smooth(h/size,0,.07)*smooth(edge,0,.08);
  }
  ctx.putImageData(img,0,0);
  // Blur both opacity and shading for the multiple-scattering fringe.
  const soft=document.createElement("canvas");
  soft.width=soft.height=size;
  const out=soft.getContext("2d")!;
  out.filter="blur("+size*.018+"px)";
  out.drawImage(canvas,0,0);
  out.globalAlpha=.64;
  out.filter="blur("+size*.004+"px)";
  out.drawImage(canvas,0,0);
  const map=new T.CanvasTexture(soft);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

function buildScene(source: T.Group, low: boolean) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38,1,.015,180);
  scene.fog=new T.FogExp2(0xfff3d9,.019);
  let seed=247;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const time={value:0};
  const sun={value:new T.Vector3()};
  const sky=new T.Mesh(new T.SphereGeometry(130,32,16),new T.ShaderMaterial({
    uniforms:{t:time,sun},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:skyFragment
  }));
  sky.renderOrder=-10;
  const key=new T.DirectionalLight(0xffd69e,2.5);
  const rim=new T.DirectionalLight(0xffedce,2);
  rim.position.set(-3,2,-3);
  scene.add(sky,key,rim,new T.HemisphereLight(0xfff7eb,0xa6d2ff,1.65));
  const ship=source.clone(true);
  const cloth:T.Material[]=[];
  ship.traverse(obj=>{
    if (!(obj instanceof T.Mesh)) return;
    obj.castShadow=false;
    const mat=obj.material.clone();
    obj.material=mat;
    cloth.push(mat);
    mat.metalness=0;
    mat.roughness=.8;
    if (/Flags|Mainsail/.test(obj.name)) {
      mat.onBeforeCompile=(shader:T.WebGLProgramParametersWithUniforms)=>{
        shader.uniforms.clockTime=time;
        shader.vertexShader="uniform float clockTime;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          float flag=smoothstep(3.09,3.16,position.y)*smoothstep(.28,.57,position.z);
          transformed.x += flag*.065*sin(position.z*29.-clockTime*8.);
          transformed.z += .029*smoothstep(.47,1.06,position.z)*sin(position.x*5.+clockTime*3.);
        `);
      };
    }
  });
  scene.add(ship);

  const clouds=Array.from({length:low?2:4},()=>new T.SpriteMaterial({
    map:cloudTexture(random,low?128:256),transparent:true,depthWrite:false,toneMapped:false
  }));
  const wisps=clouds.map(m=>{const copy=m.clone();copy.opacity=.44;return copy;});
  let variant=0;
  function puff(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number) {
    const s=new T.Sprite((h<w*.47?wisps:clouds)[variant++%clouds.length]);
    s.position.set(x,y,z);
    s.scale.set(w,h,1);
    parent.add(s);
    return s;
  }
  // Thin crosswind veils soften the edge of the flow in the low tracking shot.
  const veils=Array.from({length:low?9:18},(_,i)=>{
    const x=(i%2?1:-1)*(.8+random()*3.2);
    const s=puff(scene,x,.21,0,4+random()*5,.38+random()*.76);
    return {s,x,seed:random()*18};
  });
  const sea=streamSea(low,time,random);
  scene.add(sea.group);
  const banks=new T.Group();
  scene.add(banks);
  for(let i=0;i<(low?36:70);i++){
    const a=i*2.4, r=20+random()*19, w=6+random()*11;
    const x=Math.cos(a)*r,y=random()*16-4,z=Math.sin(a)*r;
    puff(banks,x,y,z,w*1.86,w*(.23+random()*.21));
    if(i%2===0)puff(banks,x+w*.27,y+w*.08,z,w*1.3,w*.27);
  }
  // A camera-space scattering pass keeps sunlight on the edges of the mist.
  const glow=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    uniforms:{t:time},
    vertexShader:"varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`
      varying vec2 v;
      uniform float t;
      void main(){
        vec2 p=(v-vec2(.045,t>=10.?.42:.55))*vec2(1.8,1.);
        float a=atan(p.y,p.x);
        float beam=pow(.5+.5*sin(19.*a+.3*t+sin(31.*a)),5.);
        float intensity=(.45+.1*beam)*exp(-4.6*length(p))+.52*exp(-22.*length(p));
        gl_FragColor=vec4(1.,.65,.23,intensity);
      }`
  }));
  glow.frustumCulled=false;
  glow.renderOrder=5;
  scene.add(glow);
  let land:ReturnType<typeof upperYard> | undefined;
  const target=new T.Vector3();
  function draw(gl:T.WebGLRenderer,aspect:number,t:number) {
    time.value=t;
    camera.aspect=aspect;
    const wide=t>=10;
    glow.visible=t<7.6 || wide;
    const settle=smooth(t,14.6,16.8);
    const u=smooth(t,10,15)*(1-.78*settle);
    const bob=Math.sin(t*2)*.06;
    ship.position.y=.04+bob;
    ship.rotation.set(.032*Math.sin(t*1.7),0,.038*Math.sin(t*1.3));
    ship.visible=true;
    ship.scale.setScalar(wide?.49:1);
    ship.position.x=wide?-2.35-u*2.2:0;
    ship.position.z=wide?T.MathUtils.lerp(15+(Math.min(t,15)-10)*1.71,16.65,settle):0;
    if(wide)ship.rotation.y=.28;
    scene.fog!.color.set(wide?0xc6d6e3:0xfff3d9);
    (scene.fog as T.FogExp2).density=wide?.021:.019;
    const reveal=smooth(t,12.12,13.5)*(1-settle);
    if(!land && (wide || islandSource)){
      land=upperYard(random,puff,low,islandSource);
      scene.add(land.group);
    }
    if(land){
      land.group.visible=wide;
      land.title.visible=t>12.1 && t<15.75;
      land.group.rotation.y=-.13*(1-u);
      land.title.position.y=5.1+smooth(t,12.1,13.45)*4.25;
      land.title.scale.setScalar(1+.09*reveal);
      land.title.material.opacity=smooth(t,12.1,13.15)*(1-smooth(t,14.6,15.75));
      land.group.position.z=30;
    }
    banks.visible=!wide;
    banks.position.x=Math.sin(t*.2)*1.2;
    const set=(x:number,y:number,z:number,tx:number,ty:number,tz:number,fov:number)=>{
      camera.position.set(x,y,z);
      target.set(tx,ty,tz);
      camera.fov=fov;
    };
    if(t<2.25){
      set(.66+t*.13,3.05+.055*t,.65-t*.13,0,3.25+bob,.405,30);
    }else if(t<6){
      const a=(t-2.25)/3.75;
      set(8.6-a*1.2,1.31+.48*a,2.5+2.4*a,0,1.77,2.4-a*.87,38);
    }else if(t<7.6){
      const a=t-6;
      set(-1.13+.8*a,1.29+a*.51,3.38,0,1.83+bob,.79,35);
    }else if(!wide){
      const a=(t-7.6)/2.4;
      set(1.3+a*1.9,4.7+a*4.5,-3.1-a*2,0,.85,-.5,44);
    }else{
      const distance=20*Math.max(1,1.78/aspect);
      set(1.4*(1-u),2.5+u*.18,30-distance-6*(1-u),0,3.58+u*1.66+reveal*2.54,30,39);
    }
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    if(journeyManager.skypieaAscent==="island"){
      camera.updateMatrixWorld();
      const hit=document.getElementById("merry-return");
      if(hit){
        target.copy(ship.position);
        target.y+=.78;
        target.project(camera);
        hit.style.left=((1+target.x)*50)+"%";
        hit.style.top=((1-target.y)*50)+"%";
      }
    }
    sky.position.copy(camera.position);
    sun.value.set(wide?.49:-1,.135,wide?1:-.03).normalize();
    key.position.set(6,4,wide?-2:5);
    key.intensity=wide?3.75:2.5;
    rim.intensity=wide?.53:2;
    // The distant view needs only one translucent layer above the main flow.
    if(sea.group.children[2])sea.group.children[2].visible=!wide;
    sea.boat.value.set(ship.position.x,ship.position.z,ship.scale.x);
    for(const {s,x,seed} of veils){
      s.visible=t>=2.25 && t<6;
      if(!s.visible)continue;
      const z=T.MathUtils.euclideanModulo(seed-t*2.75,18)-9;
      s.position.set(x,.18+.14*Math.sin(seed+t*2),z);
      s.scale.y=(.47+.26*Math.cos(seed))*(1-smooth(Math.abs(z),6,9));
    }
    gl.render(scene,camera);
  }
  function dispose(){
    wisps.forEach(m=>m.dispose());
    clouds.forEach(m=>{m.map?.dispose();m.dispose();});
    sea.texture.dispose();
    land?.title.material.map?.dispose();
    land?.model?.removeFromParent();
    scene.remove(ship);
    cloth.forEach(m=>m.dispose());
    const assets=new Set<T.BufferGeometry|T.Material>();
    scene.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose();
      if(o instanceof T.Mesh){assets.add(o.geometry);assets.add(o.material);}
    });
    assets.forEach(a=>a.dispose());
  }
  return {draw,dispose};
}

function upperYard(random:()=>number,puff:(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number)=>T.Sprite,low:boolean,source?:T.Group){
  const group=new T.Group();
  const model=source?.clone(true);
  if(model){
    model.rotation.y=Math.PI;
    model.scale.setScalar(.128);
    model.position.y=-.22;
    // Long crosswind banks follow the base of the mountain and the belfry.
    puff(group,3.65,8.27,2.5,4.9,1.19);
    puff(group,3.02,8.36,2.4,3.8,.86);
    for(let j=0;j<24;j++){
      puff(group,random()*38-19,random()*8+1.1,6+random()*4,10+random()*12,1.5+random()*2.5);
    }
    group.add(model);
    for(let i=0;i<(low?12:25);i++){
      puff(group,random()*30-15,.31+random()*2.5,-7+random()*5,6+random()*5,1+random()*1.35);
    }
  }else{
    buildFallback(group,random,puff,low);
  }
  const c=document.createElement("canvas");
  c.width=2048;c.height=768;
  const ctx=c.getContext("2d")!;
  ctx.font="1000 600px Impact, Arial Black, sans-serif";
  ctx.textAlign="center";
  const gradient=ctx.createLinearGradient(0,80,0,682);
  gradient.addColorStop(0,"#fff693");
  gradient.addColorStop(.45,"#ffcb00");
  gradient.addColorStop(1,"#ffab00");
  ctx.fillStyle=gradient;
  ctx.strokeStyle="#874625";
  ctx.lineWidth=14;
  ctx.letterSpacing="32px";
  ctx.shadowColor="#48260b";
  ctx.shadowBlur=27;
  ctx.shadowOffsetY=16;
  ctx.strokeText("SKYPIEA",1024,611,1910);
  ctx.fillText("SKYPIEA",1024,611,1910);
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  const title=new T.Mesh(new T.PlaneGeometry(20.8,9),new T.MeshBasicMaterial({
    map:texture,transparent:true,depthWrite:false,toneMapped:false,fog:false
  }));
  title.rotation.y=Math.PI;
  title.position.z=2.25;
  title.renderOrder=0;
  group.add(title);
  return {group,title,model};
}

function buildFallback(group:T.Group, random:()=>number, puff:(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number)=>T.Sprite, low:boolean){
  const rock=new T.IcosahedronGeometry(1,1);
  const tower=new T.CylinderGeometry(.87,1,1,12);
  const spire=new T.ConeGeometry(1,1,12);
  const cube=new T.BoxGeometry();
  const dome=new T.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI/2);
  const archTop=new T.TorusGeometry(1,.13,5,12,Math.PI);
  const ring=new T.TorusGeometry(1,.13,6,20);
  const cliff=new T.IcosahedronGeometry(1,1);
  const crag=new T.IcosahedronGeometry(1,low?2:3);
  const vertices=crag.getAttribute("position");
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const r=1+.16*Math.sin(7*x+3*y)*Math.cos(9*z)+.061*Math.sin(19*z+21*x)+.036*Math.sin(41*y+12*x);
    vertices.setXYZ(i,x*r*(1-.34*y),y*r,z*r);
  }
  crag.computeVertexNormals();
  const palette=[0x1e4943,0x4a7145,0x829555,0xffedce,0xe9a038,0x587b32,
    0xb98967,0x514855,0x749097,0x65746d,0xdeb995,0xacc5cc,0x324e4c,0xf8d891]
    .map(color=>new T.MeshStandardMaterial({color,roughness:.82}));
  // Fade the mountain roots into the White Sea without depth-cutting
  // transparent banks against an opaque horizontal plane.
  for(const mat of palette){
    mat.onBeforeCompile=(shader)=>{
      shader.vertexShader="varying vec3 islandPoint;\n"+shader.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        vec4 islandLocal=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          islandLocal=instanceMatrix*islandLocal;
        #endif
        islandPoint=(modelMatrix*islandLocal).xyz;
      `);
      shader.fragmentShader="varying vec3 islandPoint;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
        if(islandPoint.y<0.)discard;
        vec3 p=islandPoint;
        float grain=sin(p.x*51.+sin(p.y*32.))*cos(p.y*63.+sin(p.z*11.));
        outgoingLight*=.91+.08*grain+.09*sin(3.*p.x+5.*p.z+sin(p.y*7.));
        outgoingLight=mix(vec3(.57,.71,.83),outgoingLight,smoothstep(-.07,.61,p.y));
        #include <opaque_fragment>
      `);
    };
  }
  function place(geo:T.BufferGeometry,m:number,x:number,y:number,z:number,w:number,h:number,d=w){
    const obj=new T.Mesh(geo,palette[m]);
    obj.position.set(x,y,z);
    obj.scale.set(w,h,d);
    group.add(obj);
    return obj;
  }
  // Three ridges, each a little cooler and less saturated with distance.
  for(let layer=0;layer<3;layer++){
    for(let j=0;j<(low?24:42);j++){
      const x=(random()-.5)*(22+layer*5);
      const z=3+layer*5+random()*4;
      const h=(2+layer*2+random()*7)*Math.exp(-.009*x*x);
      const ridge=place(crag,[9,8,11][layer],x,0,z,1.3+random()*2.4,h*.88,2);
      ridge.rotation.z=random()*.65-.325;
      ridge.rotation.y=x*17;
    }
  }
  for(let i=0;i<110;i++){
    const x=random()*19-9.5, z=random()*5-2;
    const hill=.55+2.45*Math.exp(-.13*x*x)+random()*.51;
    place(cliff,i%3?9:8,x,0,z,1.2,hill,1.2);
    for(let j=0;j<4;j++){
      const r=.1+random()*.31;
      place(rock,i%3,x+random()-.5,hill*.87,z-.58,r,r*1.2);
    }
  }
  // Recessed arches, moulded cornices, buttresses and gold cupolas.
  function arch(x:number,y:number,z:number,r:number,h:number){
    place(cube,7,x,y+h/2,z,2*r,h,.045);
    place(dome,7,x,y+h,z,r,r,.04);
    for(const side of [-1,1])place(cube,10,x+side*r*1.13,y+h/2,z-.03,.25*r,h,.08);
    place(archTop,10,x,y+h,z-.04,r*1.12,r*1.12,.22);
  }
  function keep(x:number,z:number,base:number,w:number,h:number,white:boolean){
    const y=base+h, color=white?3:10;
    place(cube,color,x,y/2,z,w,y,w);
    const face=z-w*.5;
    for(const side of [-1,1]){
      place(cube,color,x+side*w*.47,y*.5,face,.14*w,y,w*.19);
      place(cube,10,x+side*w*.47,y-.14*w,face,.19*w,.21*w,w*.24);
    }
    for(const ratio of [.08,.63,.93,1]){
      place(cube,ratio===.93?10:color,x,base+h*ratio,z,w*1.17,.085*w,w*1.17);
    }
    arch(x,base+.1*h,face-.025,w*.18,h*.33);
    for(const side of [-1,1])arch(x+side*.19*w,base+.68*h,face-.025,w*.094,.14*h);
    place(tower,3,x,y+.14*w,z,w*.46,.26*w);
    place(dome,4,x,y+.25*w,z,.48*w,.56*w);
    place(spire,4,x,y+.91*w,z,.064*w,.56*w);
    place(rock,13,x,y+.87*w,z,.07*w,.07*w);
  }
  function sanctuary(x:number,z:number,base:number,s:number,white:boolean){
    const width=3.2*s,front=z-s*.86;
    place(cube,white?3:10,x,base*.5,z,width,base,1.68*s);
    for(let i=-1;i<=1;i++)place(cliff,9,x+i*s,0,z-.6*s,1.23*s,base*.77,1.36*s);
    place(cube,6,x,base-.18*s,z,width+.2*s,.14*s,1.94*s);
    for(let j=-6;j<=6;j++){
      place(cube,white?3:10,x+j*.25*s,base+.1*s,front,.14*s,.24*s,.19*s);
      if(j%2===0 && j!==0)arch(x+j*.23*s,base-1.15*s,front,.11*s,.71*s);
    }
    keep(x,z,base,1.06*s,2.48*s,white);
    for(const side of [-1,1])keep(x+1.24*s*side,z-.35*s,base,.52*s,(side===1?1.24:1.63)*s,white);
    for(let i=0;i<36;i++){
      const step=base-.09*i*s;
      const center=x+Math.sin(i*.064)*.59*s;
      place(cube,i%5===0?10:3,center,step*.5,front-.105*i*s,.82*s,step,.13*s);
      for(const side of [-1,1])place(cube,10,center+side*.44*s,(step+.14*s)*.5,front-.105*i*s,.095*s,step+.14*s,.13*s);
    }
    place(ring,4,x,base+1.42*s,z-.55*s,.13*s,.13*s,.13*s);
  }
  sanctuary(0,-1.26,4.08,1.08,true);
  sanctuary(-5,-1.3,2.68,.67,false);
  sanctuary(6,-1.16,2.14,.52,false);
  // Forest floor and a foreground treeline broken up into small crowns.
  for(let i=0;i<(low?115:180);i++){
    const x=random()*21-10.5,z=-4.5+random()*1.85;
    const h=.34+random()*.51+.23*Math.sin(x*1.7);
    place(cliff,12,x,0,z,1.12,h*.92,1.18);
    for(let j=0;j<5;j++){
      const r=.13+random()*.23;
      place(cliff,j%3,x+random()-.5,h*.89+random()*.19,z+random()-.5,r,r*1.26);
    }
  }
  // Giant Jack and smaller trailing tendrils grow behind the sanctuary.
  for(let i=0;i<11;i++){
    const path=Array.from({length:82},(_,j)=>{
      const y=j*.23, a=y*(i<3?.98:1.24)+i*2.094;
      const radius=i<3?.43:(.95+.66*Math.sin(i+y*.63))*smooth(y,0,4);
      return new T.Vector3(-2.15-y*.44+1.04*Math.sin(y*.51)+Math.cos(a)*radius,y,-2.92+Math.sin(a)*radius);
    });
    place(new T.TubeGeometry(new T.CatmullRomCurve3(path),105,i<3?.39:.034+.045*random(),10,false),[5,1,0][i%3],0,0,0,1,1);
  }
  for(let j=0;j<(low?26:46);j++){
    const x=random()*34-17;
    puff(group,x,1.15+random()*1.1,-3.95,4+random()*3,1.4+random()*.77);
    puff(group,x,random()*6+3,2+random()*4,8+random()*5,2+random()*3);
    puff(group,x,-.38+random()*.4,-6-random()*7,4+random()*4,2+random()*1.25);
  }
  // Combine repeated vegetation, masonry and spires into one draw per material/geometry.
  const batches=new Map<string,T.Mesh[]>();
  for(const obj of [...group.children]){
    if(!(obj instanceof T.Mesh) || obj.geometry instanceof T.TubeGeometry)continue;
    const key=obj.geometry.uuid+obj.material.uuid;
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key)!.push(obj);
    group.remove(obj);
  }
  for(const objects of Array.from(batches.values())){
    const batch=new T.InstancedMesh(objects[0].geometry,objects[0].material,objects.length);
    objects.forEach((obj,i)=>{obj.updateMatrix();batch.setMatrixAt(i,obj.matrix);});
    group.add(batch);
  }
}

// Take over just the final render pass. The original world, GL context and cached GLB stay mounted.
export function WhiteSea({source,reduced}:{source:T.Group;reduced:boolean}){
  const elapsed=useRef(0);
  const shot=useMemo(()=>buildScene(source,["low","lite"].includes(graphicsQuality.resolvedTier)),[source]);
  useEffect(()=>()=>shot.dispose(),[shot]);
  useFrame(({gl,size},delta)=>{
    const phase=journeyManager.skypieaAscent;
    if(phase!=="arrival" && phase!=="island")return;
    if(!document.hidden && !journeyManager.orientationPaused)elapsed.current+=Math.min(delta,.1);
    const duration=reduced?2.4:16.8;
    if(phase==="island") elapsed.current=Math.max(16.8,elapsed.current);
    shot.draw(gl,size.width/size.height,reduced?(phase==="island"?17:14):elapsed.current);
    if(phase==="arrival"){
      journeyManager.skypieaAscentProgress=elapsed.current/duration;
      if(elapsed.current>=duration)journeyManager.reachSkyIsland();
    }
  },2);
  return null;
}
