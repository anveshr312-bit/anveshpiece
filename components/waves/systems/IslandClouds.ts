import * as T from "three";

// Anchors in WhiteSea coordinates after the model's .122 scale and Y turn.
// Nearer is smaller Z. Leave clear sight lines to the gold roofs and the Merry.
export function islandClouds(atlas:T.Texture,depth:T.DepthTexture,low:boolean){
  const anchors:number[][]=[];
  function bank(x:number,y:number,z:number,w:number,h:number,n:number,opacity=.9){
    const count=low?Math.max(1,Math.ceil(n*.6)):n;
    for(let i=0;i<count;i++){
      const u=count===1?0:i/(count-1)-.5;
      const a=anchors.length*2.399;
      anchors.push([x+w*u,y+h*.095*Math.sin(a),z+Math.sin(a*1.72)*.32,
        w/Math.max(1,count-1)*2.12+h*.64,h*(1+.17*Math.cos(a)),opacity]);
    }
  }
  // Rear silhouettes, the vine's two crossings and the belfry ledge.
  bank(0,4.95,38.9,20,5.6,10,.54);
  bank(-4,3.52,35.5,8,2.56,6,.6);
  bank(4.3,5.6,35.6,4.5,.76,3,.65);
  bank(4.65,5.55,31.9,3.6,.53,3,.57);
  bank(6.1,8.94,36.1,4.2,.62,3,.64);
  bank(6.25,8.82,32.2,3.2,.52,3,.55);
  bank(2.97,7.98,32.6,1.55,.77,3,.99);
  // Stepped terraces and the shadowed ends of the stairs.
  bank(-.2,3.36,33.7,7.1,1.9,6,.69);
  bank(.24,2.83,28.5,3.6,1.36,6,.78);
  bank(-.18,2.36,26.5,2.82,1.21,5);
  bank(-4.15,1.89,27.5,3.1,1.21,5);
  bank(4.32,1.9,26.4,4.1,1.29,5,.82);
  // A single skirt across the front joins the forest slabs.
  bank(1.1,.29,21.8,13.18,1.44,14,1);
  bank(1.02,.02,21.1,13.2,1.42,13,.96);
  bank(.06,.60,22.1,3.4,1.52,5);
  bank(3.3,.42,21.8,2.6,1.28,4);
  bank(6.02,.81,20.5,3.42,1.33,5,1);
  bank(-8.04,.19,22.34,2.72,.49,4);
  anchors.sort((a,b)=>b[2]-a[2]);
  const geo=new T.PlaneGeometry(1,1);
  const params=new Float32Array(anchors.length*3);
  const uniforms={atlas:{value:atlas},clock:{value:0},depth:{value:depth},useDepth:{value:false}};
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`attribute vec3 profile;
      uniform float clock;
      varying vec2 coord; varying float density; varying vec4 clip;
      void main(){
        vec3 p=position;
        p.x+=.05*sin(clock*.29+profile.z);
        p.y+=.042*cos(clock*.37+profile.z);
        coord=vec2((profile.x+uv.x)*.2,uv.y);
        density=profile.y;
        clip=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        gl_Position=clip;
      }`,
    fragmentShader:`uniform sampler2D atlas,depth;
      uniform bool useDepth;
      varying vec2 coord; varying float density; varying vec4 clip;
      float distanceAt(float d){return .015*180./max(.0001,180.-d*(180.-.015));}
      void main(){
        vec4 billow=texture2D(atlas,coord);
        float a=billow.a*density;
        if(a<.006) discard;
        if(useDepth){
          float d=texture2D(depth,.5+.5*clip.xy/clip.w).r;
          a*=smoothstep(.0,.38,distanceAt(d)-clip.w);
        }
        vec3 col=mix(vec3(.32,.41,.63),vec3(1.,.87,.7),billow.r);
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.InstancedMesh(geo,mat,anchors.length);
  const obj=new T.Object3D();
  anchors.forEach(([x,y,z,w,h,a],i)=>{
    obj.position.set(x,y,z);obj.scale.set(w,h,1);
    obj.rotation.z=.13*Math.cos(i*2.17);
    obj.rotation.y=Math.PI;
    obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
    params.set([i%5,a,i*1.92],i*3);
  });
  geo.setAttribute("profile",new T.InstancedBufferAttribute(params,3));
  mesh.visible=false;mesh.frustumCulled=false;
  return {mesh,uniforms};
}
