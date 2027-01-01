import * as T from "three";

// Subdivide only the fabric faces. The flag shares a primitive with the wooden spars.
export function skyCloth(mesh:T.Mesh, time:{value:number},low:boolean){
  const src=mesh.geometry;
  const flag=mesh.name.includes("Flags");
  const geometry=new T.BufferGeometry();
  const pos=src.getAttribute("position");
  const indices=src.index;
  const count=indices?.count??pos.count;
  const buffers=[ "position", "normal", "uv" ].map(name=>({
    name,attr:src.getAttribute(name),out:[] as number[]
  }));
  for(let i=0;i<count;i+=3){
    const a=indices?.getX(i)??i,b=indices?.getX(i+1)??i+1,c=indices?.getX(i+2)??i+2;
    const fabric=!flag || (pos.getY(a)>3.1 && Math.max(pos.getZ(a),pos.getZ(b),pos.getZ(c))>.31);
    const n=fabric?(low?2:4):1;
    const vertex=(x:number,y:number)=>{
      for(const {attr,out} of buffers){
        for(let k=0;k<attr.itemSize;k++){
          out.push((attr.getComponent(a,k)*(n-x-y)+attr.getComponent(b,k)*x+attr.getComponent(c,k)*y)/n);
        }
      }
    };
    for(let x=0;x<n;x++)for(let y=0;y<n-x;y++){
      vertex(x,y);vertex(x+1,y);vertex(x,y+1);
      if(x+y+1<n){vertex(x+1,y);vertex(x+1,y+1);vertex(x,y+1);}
    }
  }
  for(const {name,attr,out} of buffers)geometry.setAttribute(name,new T.Float32BufferAttribute(out,attr.itemSize));
  mesh.geometry=geometry;
  const material=mesh.material as T.MeshStandardMaterial;
  material.customProgramCacheKey=()=>flag?"sky-pennant":"sky-sail";
  material.onBeforeCompile=shader=>{
    shader.uniforms.clockTime=time;
    shader.vertexShader="uniform float clockTime;\n"+shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      float gust=sin(clockTime*2.7)+.33*sin(clockTime*4.6);
      ${flag?`
        float freeEdge=smoothstep(.293,.596,position.z)*step(3.1,position.y);
        float wave=position.z*27.-clockTime*10.+position.y*4.+gust;
        transformed.x+=freeEdge*(.041*sin(wave)+.012*sin(2.3*wave+clockTime*3.));
        transformed.y+=freeEdge*(.014*gust+.009*cos(wave*1.7));
        transformed.z-=freeEdge*(.012+.008*sin(wave));
      `:`
        float belly=smoothstep(.94,1.6,position.y)*(1.-smoothstep(2.,2.73,position.y));
        transformed.z+=belly*(.055*gust+.026*sin(8.*position.x-3.*clockTime+position.y)
          +.011*sin(21.*position.x+4.*position.y-clockTime*5.));
      `}
    `);
    shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_begin>",`
      #include <normal_fragment_begin>
      vec3 fold=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      normal=normalize(mix(normal,fold,.56));
    `);
  };
  return geometry;
}
