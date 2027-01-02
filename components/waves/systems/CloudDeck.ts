import * as T from "three";

// Five independent, prelit density profiles share one upload and one draw.
let cachedPixels:Uint8Array|undefined;
function atlasPixels(){
  if(cachedPixels)return cachedPixels;
  const n=128, pixels=new Uint8Array(5*n*n*4);
  let seed=281;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let tile=0;tile<5;tile++){
    const shapes=Array.from({length:32},(_,i)=>{
      const a=random()*6.283,r=random()*.54;
      return [Math.cos(a)*r,Math.sin(a)*r*.71,(i<7?.36:.13)+random()*.21];
    });
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=2*x/n-1,v=2*y/n-1;
      let z=-1, shade=0, weight=0;
      for(let j=0;j<shapes.length;j++){
        const shape=shapes[j],cx=shape[0],cy=shape[1],r=shape[2];
        const d=r*r-(u-cx)**2-(v-cy)**2;
        z=Math.max(z,d);
        if(d<=-.08)continue;
        const q=d+.08,w=q*q*q;
        weight+=w;
        shade+=w*(.46+.29*v+.19*(v-cy+u-cx)/r);
      }
      const k=4*(5*n*y+n*tile+x);
      pixels[k]=T.MathUtils.clamp(255*shade/Math.max(.000001,weight),0,255);
      pixels[k+3]=255*T.MathUtils.smoothstep(z,-.075,.065)*(1-T.MathUtils.smoothstep(Math.max(Math.abs(u),Math.abs(v)),.79,.98));
    }
  }
  return cachedPixels=pixels;
}

function bakeAtlas(){
  const map=new T.DataTexture(atlasPixels(),640,128);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

export function makeDeck(low:boolean){
  const map=bakeAtlas(), scene=new T.Scene(), camera=new T.PerspectiveCamera(58,1,.05,60);
  const count=low?12:21;
  const geo=new T.PlaneGeometry(1,1);
  const tile=new T.InstancedBufferAttribute(Float32Array.from({length:count},(_,i)=>i%5),1);
  geo.setAttribute("tile",tile);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,
    uniforms:{atlas:{value:map},strength:{value:1}},
    vertexShader:`attribute float tile; varying vec2 coord;varying float fade;
      void main(){
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        coord=vec2((uv.x+tile)*.2,uv.y);
        fade=smoothstep(.7,3.,-eye.z);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`uniform sampler2D atlas;uniform float strength;varying vec2 coord;varying float fade;
      void main(){
        vec4 fog=texture2D(atlas,coord);
        vec3 tint=mix(vec3(.31,.4,.62),vec3(1.,.87,.69),fog.r);
        gl_FragColor=vec4(tint,fog.a*fade*strength);
        #include <colorspace_fragment>
      }`
  });
  const clouds=new T.InstancedMesh(geo,mat,count);
  clouds.frustumCulled=false;
  scene.add(clouds);
  const scratch=new T.Object3D();
  return {
    map,
    warm(gl:T.WebGLRenderer){gl.initTexture(map);return gl.compileAsync(scene,camera);},
    draw(gl:T.WebGLRenderer,t:number,down:boolean,still:boolean){
      if(Math.abs(t)>.86)return;
      camera.aspect=gl.domElement.width/gl.domElement.height;
      camera.updateProjectionMatrix();
      const drift=still?0:t;
      mat.uniforms.strength.value=1-T.MathUtils.smoothstep(Math.abs(t),.09,.86);
      for(let i=0;i<count;i++){
        const a=i*2.4, side=i%2?1:-1;
        const z=4+13*(count-i)/count;
        const size=z*(.73+.29*Math.cos(i*7));
        scratch.position.set((i===0?0:Math.sin(a)*.54)*z*camera.aspect+side*drift*1.8,
          z*(.42*Math.cos(a*3.1)+(down?1:-1)*drift*(.9+i%3*.42)), -z+drift*7);
        scratch.scale.set(size*1.55,size,1);
        scratch.rotation.set(.14*Math.sin(a),.12*Math.cos(a),.17*Math.cos(i));
        scratch.updateMatrix();
        clouds.setMatrixAt(i,scratch.matrix);
      }
      clouds.instanceMatrix.needsUpdate=true;
      const auto=gl.autoClear;
      try{gl.autoClear=false;gl.render(scene,camera);}finally{gl.autoClear=auto;}
    },
    dispose(){map.dispose();geo.dispose();mat.dispose();clouds.dispose();}
  };
}
