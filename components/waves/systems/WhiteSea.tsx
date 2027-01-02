import { islandClouds } from "./IslandClouds";
import { makeDeck } from "./CloudDeck";
import { cloudLanding, streamBody } from "./Ascent";
import { assetPath } from "@/lib/assetPath";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { skyCloth } from "./SkyCloth";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { journeyManager } from "./JourneyManager";
import { returnTime, CLOUD_EXIT } from "./SkyReturn";
import { graphicsQuality } from "./GraphicsQuality";

let islandSource:T.Group|undefined;
let islandRequest:Promise<void>|undefined;
export function preloadSkyIsland(){
  if(islandRequest)return islandRequest;
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const url=assetPath("/models/ports/skypiea-realistic.glb");
  // Read the entire body before parsing. A truncated stream can otherwise
  // strand FileLoader's shared in-flight entry across subsequent visits.
  async function download(){
    for(let attempt=0;;attempt++){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),30000);
      try{
        const response=await fetch(url,{signal:controller.signal,cache:attempt?"reload":"default"});
        if(!response.ok)throw new Error("Island HTTP "+response.status);
        const bytes=await response.arrayBuffer();
        if(bytes.byteLength<12 || new DataView(bytes).getUint32(8,true)!==bytes.byteLength)
          throw new Error("Incomplete island GLB");
        return bytes;
      }catch(error){
        if(attempt)throw error;
      }finally{clearTimeout(timer);}
    }
  }
  islandRequest=download().then(bytes=>loader.parseAsync(bytes,url.slice(0,url.lastIndexOf("/")+1)))
    .then(({scene})=>{islandSource=scene;})
    .catch(error=>{
      islandRequest=undefined;
      console.error("Skypiea model unavailable",error);
    });
  return islandRequest;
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
  vec3 col=mix(vec3(1.,.85,.64),vec3(.12,.5,.76),smoothstep(-.04,.41,h));
  vec2 p=3. * d.xz/(h+.17)+vec2(.035*t,0.);
  float n=.53*noise(p)+.27*noise(p*2.35)+.14*noise(p*5.)+.06*noise(p*11.);
  col=mix(col,mix(vec3(.27,.4,.61),vec3(1.,.94,.81),smoothstep(.46,.75,n)),
          smoothstep(.32,.58,n)*smoothstep(.01,.11,h));
  col+=vec3(1.,.61,.21)*(.37*exp(-4.*r)+.8*exp(-22.*r));
  col+=vec3(1.,1.,.84)*(1.-smoothstep(.032,.036,r));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

// Height and lighting data for the White Sea, independent of the matte artwork.
let relief:T.DataTexture|undefined;
export function prepareSkyClouds(){
  if(relief)return;
  const n=384, h=new Float32Array(n*n);
  let seed=315;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let j=0;j<1900;j++){
    const x=rand()*n,y=rand()*n,r=3+rand()*(j<245?25:9);
    const base=j<245?rand()*7:h[Math.floor(y)*n+Math.floor(x)]*.81;
    for(let v=Math.ceil(y-r);v<=y+r;v++)for(let u=Math.ceil(x-r);u<=x+r;u++){
      const q=r*r-(u-x)**2-(v-y)**2;
      if(q<=0)continue;
      const k=((v+n)%n)*n+(u+n)%n;
      const z=base+Math.sqrt(q)*.74;
      h[k]=Math.max(z,h[k])+Math.max(0,4-Math.abs(z-h[k]))**2/16;
    }
  }
  const data=new Uint8Array(n*n*4);
  const at=(x:number,y:number)=>h[((y+n)%n)*n+(x+n)%n];
  for(let i=0;i<h.length;i++){
    const x=i%n,y=Math.floor(i/n);
    const dx=(at(x+2,y)-at(x-2,y))*.25,dy=(at(x,y+2)-at(x,y-2))*.25;
    const light=(.55+dx*.78+dy*.22)/Math.sqrt(1+dx*dx+dy*dy);
    data[i*4]=Math.min(255,h[i]*8);
    data[i*4+1]=T.MathUtils.clamp(112+light*125,0,255);
    data[i*4+2]=T.MathUtils.clamp(128+6*(h[i]-at(x-9,y+3)),0,255);
    data[i*4+3]=255;
  }
  relief=new T.DataTexture(data,n,n);
  relief.wrapS=relief.wrapT=T.RepeatWrapping;
  relief.generateMipmaps=true;
  relief.magFilter=T.LinearFilter;
  relief.minFilter=T.LinearMipmapLinearFilter;
  relief.needsUpdate=true;
}

// One draw call for both shoulders of the bow. The crest rolls outwards,
// falls and dissolves before the trough closes.
function bowClouds(low:boolean,time:{value:number}){
  const geo=new T.BufferGeometry();
  const count=low?48:108;
  geo.setAttribute("position",new T.BufferAttribute(new Float32Array(count*3),3));
  const mat=new T.ShaderMaterial({
    uniforms:{t:time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float t;
      varying float opacity;
      void main(){
        float i=float(gl_VertexID);
        float side=mod(i,2.)*2.-1.;
        float age=fract(t*(t<10.?.74:.42)+i*.618034);
        float seed=fract(i*.35741);
        float roll=sin(age*3.14159);
        vec3 p=vec3(side*(.3+.86*age+.24*roll*seed),
          .085+roll*(.11+.25*seed),1.21-age*(3.5+seed));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((.25+age*.5)*590./max(.3,-mv.z),1.,112.);
        // Fade near the keel, cloud deck and lens rather than clipping cards.
        float clearHull=smoothstep(.36,.72,abs(p.x));
        float clearDeck=smoothstep(.08,.22,p.y);
        opacity=roll*(.34+.5*smoothstep(.25,.61,t)*(1.-smoothstep(.61,1.65,t)))*clearHull*clearDeck*smoothstep(.55,2.4,-mv.z)
          *max(smoothstep(0.,2.35,t),smoothstep(.32,.61,t)*(1.-smoothstep(.61,1.65,t)));
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(1.,.93,.82,opacity*(1.-smoothstep(.05,1.,dot(p,p))));
      }`
  });
  const points=new T.Points(geo,mat);
  points.frustumCulled=false;
  return points;
}

function streamSea(low:boolean,time:{value:number}){
  prepareSkyClouds();
  const boat={value:new T.Vector3()};
  const grid=new T.PlaneGeometry(1,1,low?90:168,low?92:176);
  const pos=grid.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)*2,v=pos.getY(i)*2;
    pos.setXYZ(i,u*(11+42*u**4),0,-v*(13+44*v**4));
  }
  const shared=`
    uniform sampler2D relief;
    uniform float t;
    uniform vec3 boat;
    vec2 flow(){return t>=10.?vec2(.628793,.777573):vec2(0.,1.);}
    vec2 localHull(vec2 xz){
      vec2 d=(xz-boat.xy)/boat.z,f=flow();
      return vec2(dot(d,vec2(f.y,-f.x)),dot(d,f));
    }
    varying vec2 field;
    varying vec3 world;
    varying float trough;
    const mat2 turn=mat2(.8,.6,-.6,.8);
  `;
  const mat=new T.ShaderMaterial({
    uniforms:{boat,t:time,relief:{value:relief}},
    vertexShader:shared+`
      void main(){
        bool wide=t>=10.;
        world=position+vec3(0.,0.,wide?17.:0.);
        vec2 d=localHull(world.xz);
        float aft=max(0.,1.56-d.y);
        float curl=sin(4.6*(aft-t*(wide?.84:1.72)));
        float edge=abs(d.x)-.18-.54*smoothstep(0.,1.55,aft)-.122*aft-.048*curl;
        float wake=smoothstep(0.,1.1,aft)*(1.-smoothstep(2.,9.,aft));
        trough=wake*((.23+.042*curl)*exp(-edge*edge*8.)-.19*(1.-smoothstep(-.46,.08,edge)));
        field=(world.xz+flow()*t*(wide?.61:1.42))*.055;
        // Sample a filtered mip instead of moving sub-grid detail through vertices.
        float a=textureLod(relief,field,3.2).r;
        float nearHull=smoothstep(.5,3.5,length(d*vec2(1.,.62)));
        world.y=.095+(a-.53)*mix(.19,1.04,nearHull)+trough*boat.z;
        if(wide)world.y-=smoothstep(23.,30.,world.z)*1.7;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:shared+`
      void main(){
        vec3 a=texture2D(relief,field).rgb;
        vec3 b=texture2D(relief,turn*field*2.31).rgb;
        vec3 c=texture2D(relief,(field+flow()*t*(t>=10.?.018:.037))*6.43+.055*b.r).rgb;
        vec3 f=.56*a+.3*b+.14*c;
        float l=.57*f.g+.3*f.r+.22*f.b+.19*trough;
        vec3 col=mix(vec3(.22,.28,.47),vec3(.45,.52,.68),smoothstep(.33,.72,l));
        col=mix(col,vec3(1.,.73,.5),smoothstep(.61,.87,l));
        col=mix(col,vec3(1.,.96,.89),smoothstep(.035,.27,trough)*(.41+.55*c.g));
        vec2 d=localHull(world.xz);
        col*=1.-.42*exp(-dot(d*d,vec2(1.6,.39)));
        float dist=distance(world,cameraPosition);
        col=mix(col,vec3(.96,.87,.73),smoothstep(10.,30.,dist));
        float fog=smoothstep(10.,12.5,t)*smoothstep(19.,24.,world.z);
        col=mix(col,vec3(.83,.84,.86),fog*.65);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  const group=new T.Mesh(grid,mat);
  group.frustumCulled=false;
  return {group,boat};
}

function makeSkyTitle(){
  const c=document.createElement("canvas");
  c.width=2048;c.height=512;
  const ctx=c.getContext("2d")!;
  ctx.textAlign="center";
  ctx.font="bold 343px Georgia, serif";
  ctx.letterSpacing="32px";
  ctx.lineJoin="round";
  const gold=ctx.createLinearGradient(0,128,0,414);
  gold.addColorStop(0,"#fffef3");
  gold.addColorStop(.39,"#fff3ac");
  gold.addColorStop(.56,"#ffce58");
  gold.addColorStop(.88,"#ed902b");
  gold.addColorStop(1,"#ffdf7e");
  ctx.shadowColor="#122840bc";
  ctx.shadowBlur=32;
  ctx.shadowOffsetY=13;
  ctx.strokeStyle="#52331e";
  ctx.lineWidth=16;
  ctx.strokeText("SKYPIEA",1040,404,1870);
  ctx.shadowColor="transparent";
  ctx.strokeStyle="#fff3b3";
  ctx.lineWidth=6;
  ctx.strokeText("SKYPIEA",1040,395,1870);
  ctx.fillStyle=gold;
  ctx.fillText("SKYPIEA",1040,395,1870);
  ctx.font="bold 56px Georgia, serif";
  ctx.letterSpacing="18px";
  ctx.fillStyle="#343946";
  ctx.strokeStyle="#ffefc5";
  ctx.lineWidth=7;
  ctx.strokeText("THE SKY ISLAND",1033,92);
  ctx.fillText("THE SKY ISLAND",1033,92);
  for(const x of [324,1724]){
    ctx.fillRect(x-198,68,396,6);
    ctx.save();
    ctx.translate(x,71);
    ctx.rotate(Math.PI/4);
    ctx.fillRect(-16,-16,32,32);
    ctx.restore();
  }
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  const sweep={value:-1};
  const material=new T.MeshBasicMaterial({
    map:texture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.sweep=sweep;
    shader.fragmentShader="uniform float sweep;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
      #include <map_fragment>
      float glint=vMapUv.x-.085*vMapUv.y-sweep;
      diffuseColor.rgb+=vec3(.65,.52,.34)*exp(-360.*glint*glint);
    `);
  };
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material);
  mesh.renderOrder=10;
  mesh.frustumCulled=false;
  return {mesh,update(t:number,camera:T.PerspectiveCamera){
    mesh.visible=t>11.92 && t<15.85;
    if(!mesh.visible)return;
    const enter=smooth(t,11.92,12.56),leave=smooth(t,14.9,15.85);
    const height=2*Math.tan(camera.fov*Math.PI/360);
    const width=height*Math.min(.88*camera.aspect,.91);
    const size=width*(1+.19*(1-enter)+.042*smooth(t,12.56,15.85));
    mesh.position.set(0,height*(.317-.053*(1-enter)+.028*leave),-1);
    mesh.scale.set(size,size*.25,1);
    material.opacity=enter*(1-leave);
    sweep.value=1.4*smooth(t,12.35,13.97)-.24;
  }};
}

function buildScene(source: T.Group, low: boolean) {
  const deck=makeDeck(low);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38,1,.015,180);
  const title=makeSkyTitle();
  camera.add(title.mesh);
  scene.add(camera);
  scene.fog=new T.FogExp2(0xfff3d9,.019);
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
  scene.add(sky,key,rim,new T.HemisphereLight(0xfff7eb,0xadcfff,1.26));
  const ship=source.clone(true);
  const cloth:(T.Material|T.BufferGeometry)[]=[];
  const fabricTone=new Map<T.MeshStandardMaterial,T.Color>();
  const still=new T.WebGLRenderTarget(1,1);
  // Replay depth too, so the live sea cannot cover the trees or mountain.
  still.depthTexture=new T.DepthTexture(1,1);
  const banks=islandClouds(deck.map,still.depthTexture,low);
  scene.add(banks.mesh);
  const plate=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{colour:{value:still.texture},depthMap:{value:still.depthTexture}},
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D colour,depthMap;
      void main(){
        gl_FragDepth=texture2D(depthMap,v).r;
        gl_FragColor=texture2D(colour,v);
        #include <colorspace_fragment>
      }`
  }));
  plate.frustumCulled=false;
  plate.visible=false;
  plate.renderOrder=-20;
  scene.add(plate);
  let cached=false;
  ship.traverse(obj=>{
    if (!(obj instanceof T.Mesh)) return;
    obj.castShadow=false;
    const mat=obj.material.clone();
    obj.material=mat;
    cloth.push(mat);
    if(mat instanceof T.MeshStandardMaterial)fabricTone.set(mat,mat.color.clone());
    mat.metalness=0;
    mat.roughness=.8;
    if (/Flags|Mainsail/.test(obj.name)) {
      cloth.push(skyCloth(obj,time,low));
    }
  });
  scene.add(ship);

  const mistMaterials:T.Material[]=[];
  const sea=streamSea(low,time);
  const spray=bowClouds(low,time);
  scene.add(sea.group,spray);
  let land:T.Group|undefined;
  const target=new T.Vector3();
  function installIsland(){
    if(!land && islandSource){
      // Only clone transforms. The loader owns the original textures and meshes.
      land=islandSource.clone(true);
      land.rotation.y=Math.PI;
      land.scale.setScalar(.122);
      land.position.set(0,.06,30);
      // Shade low mist at the actual surface depth. No translucent cards
      // can cross a roof, and the original texture maps remain shared.
      land.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return;
        const shade=(original:T.Material)=>{
          const mat=original.clone();
          mistMaterials.push(mat);
          mat.onBeforeCompile=shader=>{
            shader.uniforms.skyTime=time;
            shader.vertexShader="varying vec3 mistWorld;\n"+shader.vertexShader.replace("#include <project_vertex>",`
              #include <project_vertex>
              mistWorld=(modelMatrix*vec4(transformed,1.)).xyz;
            `);
            shader.fragmentShader="varying vec3 mistWorld;uniform float skyTime;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
              float foot=.72+.09*sin(2.*mistWorld.x)+.06*sin(3.1*mistWorld.z);
              float veil=(1.-smoothstep(.05,foot,mistWorld.y))
                *smoothstep(2.,8.,distance(cameraPosition,mistWorld))
                *smoothstep(10.,12.5,skyTime);
              outgoingLight=mix(outgoingLight,vec3(.83,.84,.86),veil*.86);
              #include <opaque_fragment>
            `);
          };
          return mat;
        };
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(shade):shade(mesh.material);
      });
      scene.add(land);
    }
  }

  function draw(gl:T.WebGLRenderer,aspect:number,t:number,holdPose=false) {
    time.value=t;
    camera.aspect=aspect;
    const wide=t>=10;
    const portrait=1-smooth(aspect,.56,1.35);


    const u=smooth(t,10,16.8);
    const settle=1-smooth(t,.27,1.84);
    const bob=Math.sin(t*2)*.06;
    const plunge=settle*cloudLanding(t,streamBody.v);
    ship.position.y=(wide?.032:.034)+bob*.66+plunge;
    ship.rotation.set(-.17*settle+.032*Math.sin(t*1.7),0,.038*Math.sin(t*1.3));
    ship.visible=true;
    fabricTone.forEach((original,material)=>{
      material.color.copy(original);
      if(wide)material.color.multiplyScalar(.57);
    });
    ship.scale.setScalar(wide?.56:1);
    ship.position.x=wide?T.MathUtils.lerp(-3.23,-.57,portrait):0;
    ship.position.z=wide?17.68+u*.32-portrait*1.55:0;
    if(wide)ship.rotation.y=.68;
    scene.fog!.color.set(wide?0xd7e8ef:0xfff3d9);
    (scene.fog as T.FogExp2).density=wide?.016:.019;
    if(land)land.visible=wide;
    const set=(x:number,y:number,z:number,tx:number,ty:number,tz:number,fov:number)=>{
      camera.position.set(x,y,z);
      target.set(tx,ty,tz);
      camera.fov=fov;
    };
    if(t<2.25){
      if(t<1.24)set(5.2,1.7,-4.2,0,1.5+plunge,0,37+portrait*20);
      else set(1.04+t*.21,2.87+.076*t,.94-t*.34,0,3.19+bob-.084*t,.405,32+portrait*11);
    }else if(t<6){
      const a=(t-2.25)/3.75;
      set(8.6-a*1.2,1.31+.48*a,2.5+2.4*a,0,1.77,1.25-a*.64,38+portrait*18);
    }else if(t<7.6){
      const a=t-6;
      set(-2.65+.92*a,1.08+a*.34,4.26,0,1.59+bob,.79,37+portrait*19);
    }else if(!wide){
      const a=(t-7.6)/2.4;
      set(1.3+a*1.9,4.7+a*4.5,-3.1-a*2,0,1.29,-.18,47+portrait*13);
    }else{
      set(.39*(1-u),1.79+.56*portrait,7.54+.46*u-portrait*4,0,3.55+.56*portrait,30,37+portrait*8);
    }
    if(journeyManager.skypieaAscent==="descending" && !holdPose){
      const sec=returnTime(journeyManager.skypieaAscentProgress)+CLOUD_EXIT;
      const pull=smooth(sec,.36,2.12), dive=smooth(sec,1.52,CLOUD_EXIT);
      ship.position.z-=3.6*pull;
      ship.position.x+=(.8-.98*portrait)*pull;
      ship.position.y+=.27*Math.sin(pull*Math.PI)-1.45*dive;
      ship.rotation.set(.38*dive-.09*Math.sin(pull*Math.PI),.68-1.48*pull,-.16*pull);
      camera.position.y+=2.3*pull;
      target.x+=(ship.position.x-target.x)*pull;
      target.y+=(ship.position.y+1.77-target.y)*pull;
      target.z+=(ship.position.z-target.z)*pull;
    }
    if(!wide){camera.position.y+=bob*.4;target.y+=bob*.24;}
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    title.update(t,camera);
    if(journeyManager.skypieaAscent==="island"){
      camera.updateMatrixWorld();
      const hit=document.getElementById("merry-return");
      if(hit){
        target.copy(ship.position);
        target.y=.032+portrait*.78+(1-portrait)*.63;
        target.project(camera);
        hit.style.left=((1+target.x)*50)+"%";
        hit.style.top=Math.min(81,(1-target.y)*50)+"%";
      }
    }
    sky.position.copy(camera.position);
    sun.value.set(wide?-.87:-1,.24,wide?1:-.03).normalize();
    key.position.set(wide?-7:6,3,wide?1:5);
    key.intensity=wide?3.48:2.5;
    rim.intensity=wide?.74:2;
    spray.position.copy(ship.position);
    spray.rotation.y=ship.rotation.y;
    spray.scale.copy(ship.scale).multiplyScalar(1+.72*Math.exp(-(((t-.52)/.16)**2)));
    sea.boat.value.set(ship.position.x,ship.position.z,ship.scale.x);
    // During the fixed hold, draw the static island only once. Sea
    // and the Merry remain live. Re-bake on viewport or camera changes.
    const hold=gl.capabilities.isWebGL2 && land && journeyManager.skypieaAscent==="island";
    const w=Math.min(low?960:1920,gl.domElement.width);
    const h=Math.max(1,Math.round(w/aspect));
    banks.mesh.visible=false;
    if(hold && land){
      if(!cached || still.width!==w || still.height!==h){
        still.setSize(w,h);
        const old=gl.getRenderTarget();
        ship.visible=spray.visible=sea.group.visible=false;
        try{
          gl.setRenderTarget(still);
          gl.render(scene,camera);
          cached=true;
        }finally{
          gl.setRenderTarget(old);
          ship.visible=spray.visible=sea.group.visible=true;
        }
      }
      plate.visible=true;
      sky.visible=false;
      land.visible=false;
    }else cached=false;
    banks.mesh.visible=wide && !!land;
    banks.uniforms.useDepth.value=!!hold;
    banks.uniforms.clock.value=holdPose?17:t;
    gl.render(scene,camera);
    if(hold && land){
      plate.visible=false;
      sky.visible=true;
      land.visible=true;
    }
  }
  function dispose(){
    deck.dispose();
    still.dispose();
    title.mesh.material.map?.dispose();
    land?.removeFromParent();
    scene.remove(ship);
    mistMaterials.forEach(m=>m.dispose());
    cloth.forEach(m=>m.dispose());
    const assets=new Set<T.BufferGeometry|T.Material>();
    scene.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose();
      if(o instanceof T.Mesh || o instanceof T.Points){assets.add(o.geometry);assets.add(o.material);}
    });
    assets.forEach(a=>a.dispose());
  }
  async function prepareIsland(gl:T.WebGLRenderer,passenger?:T.Group|null){
    installIsland();
    // The passenger normally belongs to the lens scene. Compile it under
    // the White Sea lights and fog without attaching it to the ship yet.
    const jobs=[gl.compileAsync(scene,camera)];
    if(passenger) jobs.push(gl.compileAsync(passenger,camera,scene));
    await Promise.allSettled(jobs);
    // A render target uses linear output, including the cached island plate.
    const scratch=new T.WebGLRenderTarget(1,1);
    const previous=gl.getRenderTarget();
    let ready:Promise<unknown>;
    try{
      gl.setRenderTarget(scratch);
      ready=gl.compileAsync(scene,camera);
    }finally{
      gl.setRenderTarget(previous);
      scratch.dispose();
    }
    await ready.catch(()=>{ /* first draw remains a fallback */ });
  }
  async function prime(gl:T.WebGLRenderer){
    // Render both views privately to force lazy VAO, texture and shader setup.
    const scratch=new T.WebGLRenderTarget(64,36);
    const old=gl.getRenderTarget();
    try{
      gl.setRenderTarget(scratch);
      draw(gl,16/9,17,true);
      draw(gl,16/9,0,true);
    }finally{
      gl.setRenderTarget(old);
      scratch.dispose();
    }
    await gl.compileAsync(scene,camera).catch(()=>{});
  }
  return {draw,dispose,ship,prime,prepareIsland,deck,warm:(gl:T.WebGLRenderer)=>Promise.allSettled([gl.compileAsync(scene,camera),deck.warm(gl)])};
}

// Take over just the final render pass. The original world, GL context and cached GLB stay mounted.
export function WhiteSea({source,reduced,passenger,onReady}:{onReady:()=>void;source:T.Group;reduced:boolean;passenger?:{current:T.Group|null}}){
  const elapsed=useRef(0);
  const shot=useMemo(()=>buildScene(source,["low","lite"].includes(graphicsQuality.resolvedTier)),[source]);
  const glContext=useThree(state=>state.gl);
  useEffect(()=>{
    let cancelled=false;
    let frame=0;
    const warm=shot.warm(glContext);
    // Upload at most one unique island texture per frame during flight.
    // A skip can otherwise send the whole GLB to the GPU on the same draw.
    void preloadSkyIsland().then(()=>{
      if(cancelled)return;
      if(!islandSource){journeyManager.resumeBlueSea();return;}
      const maps=new Set<T.Texture>();
      islandSource.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        for(const mat of Array.isArray(o.material)?o.material:[o.material]){
          for(const value of Object.values(mat))if(value instanceof T.Texture)maps.add(value);
        }
      });
      const queue=Array.from(maps);
      const variants=warm.then(()=>cancelled ? undefined : shot.prepareIsland(glContext,passenger?.current));
      function upload(){
        const map=queue.pop();
        if(cancelled)return;
        if(!map){
          void variants.then(async()=>{
            if(cancelled)return;
            await shot.prime(glContext);
            if(!cancelled)onReady();
          });
          return;
        }
        glContext.initTexture(map);
        frame=requestAnimationFrame(upload);
      }
      frame=requestAnimationFrame(upload);
    });
    return ()=>{cancelled=true;cancelAnimationFrame(frame);shot.dispose();};
  },[shot,glContext,onReady,passenger]);
  useFrame(({gl,size,scene,camera},delta)=>{
    const phase=journeyManager.skypieaAscent;
    if(phase==="ascending" || phase==="swapping" || phase==="preparing"){gl.render(scene,camera);return;}
    if(phase==="descending" && reduced){
      if(journeyManager.skypieaAscentProgress<.5)shot.draw(gl,size.width/size.height,17,true);
      else gl.render(scene,camera);
      return;
    }
    const octopus=passenger?.current;
    if(octopus && phase==="descending" && returnTime(journeyManager.skypieaAscentProgress)<0
        && octopus.parent!==shot.ship)shot.ship.add(octopus);
    if(phase==="descending" && !reduced && returnTime(journeyManager.skypieaAscentProgress)<0){
      elapsed.current+=Math.min(delta,.08);
      shot.draw(gl,size.width/size.height,Math.max(16.8,elapsed.current));
      return;
    }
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
  useFrame(({gl})=>{
    const phase=journeyManager.skypieaAscent,u=journeyManager.skypieaAscentProgress;
    if(phase==="ascending")shot.deck.draw(gl,(u-1)*(reduced?1.9:7.6),false,reduced);
    if(phase==="arrival")shot.deck.draw(gl,elapsed.current,false,reduced);
    if(phase==="descending")shot.deck.draw(gl,reduced?(u-.5)*2:returnTime(u),true,reduced);
  },3);
  return null;
}
