import * as T from "three";

// Foreground-only blur. Preserve the main framebuffer and the boat beneath it.
export function makeLens(){
  const close=new T.Scene();
  const key=new T.DirectionalLight(0xffead7,1.65);
  close.add(key,new T.HemisphereLight(0xdceaff,0x889bb6,1.34));
  const layer=new T.WebGLRenderTarget(1,1);
  const temp=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const screen=new T.Scene(), color=new T.Color();
  const uniforms={
    source:{value:layer.texture},axis:{value:new T.Vector2()},
    slide:{value:0},contact:{value:-1},gaussian:{value:false},finish:{value:true}
  };
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform sampler2D source;
      uniform vec2 axis;
      uniform bool gaussian,finish;
      uniform float contact,slide;
      void main(){
        vec4 c=vec4(0.);
        if(contact>=0.){
          // Extend the mantle across the glass until the hull transfer finishes.
          float press=1.-smoothstep(.19,.56,contact);
          vec4 skin=texture2D(source,vec2(.5,.62)+(v-.5)*.12);
          c=texture2D(source,v);
          c.rgb+=(1.-c.a)*press*skin.rgb/max(.001,skin.a);
          c.a+=press*(1.-c.a);
          vec2 p=v-vec2(.5,.46);
          float streak=.035*sin(57.*p.x+4.*p.y)+.017*sin(139.*p.x+8.*p.y);
          float trail=smoothstep(-.18-min(.64,slide),-.04-min(.64,slide),p.y+streak)
            *(1.-smoothstep(.04,.26,p.y+streak))*(1.-smoothstep(.21,.43,abs(p.x)+streak));
          float wet=trail*(.07+streak)*smoothstep(.44,1.3,contact)*(1.-smoothstep(1.8,2.74,contact));
          c=mix(c,vec4(.85,.94,1.,1.),wet);
        }else if(gaussian){
          float total=0.;
          for(int i=-8;i<=8;i++){
            float d=float(i)*.32;
            float w=exp(-.5*d*d);
            c+=texture2D(source,v+axis*d)*w;
            total+=w;
          }
          c/=total;
        }else{
          for(int i=0;i<9;i++){
            float d=float(i)/8.;
            c+=texture2D(source,v+axis*d)*(1.-.8*d);
          }
          c/=5.4;
        }
        if(!finish){gl_FragColor=c;return;}
        gl_FragColor=vec4(c.rgb/max(.0001,c.a),c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  quad.frustumCulled=false;
  screen.add(quad);
  let shake:Animation|undefined;
  const ease=T.MathUtils.smoothstep;
  return {
    close,key,screen,
    prepare(gl:T.WebGLRenderer,camera:T.Camera){
      const page=gl.domElement.closest("main");
      const previous=page?.style.willChange;
      if(page)page.style.willChange="transform";
      const old=gl.getRenderTarget();
      try{
        const canvas=gl.domElement;
        const scale=Math.min(1,1024/Math.max(canvas.width,canvas.height));
        const w=Math.round(canvas.width*scale),h=Math.round(canvas.height*scale);
        layer.setSize(w,h);
        temp.setSize(w,h);
        const programs=[gl.compileAsync(screen,camera),gl.compileAsync(close,camera)];
        gl.setRenderTarget(layer);
        programs.push(gl.compileAsync(close,camera));
        gl.setRenderTarget(temp);
        programs.push(gl.compileAsync(screen,camera));
        // Compile the actual model and upload morph targets while the
        // stream is playing. A private render target keeps the rig offscreen.
        let cancelled=false;
        void Promise.all(programs).then(()=>{
          if(cancelled)return;
          const saved=gl.getRenderTarget();
          try{
            gl.setRenderTarget(layer);
            const preview=new T.PerspectiveCamera(46,1,.1,20);
            preview.position.z=6;
            gl.render(close,preview);
          }finally{gl.setRenderTarget(saved);}
        }).catch(()=>{ /* lazy compilation on first draw */ });
        return ()=>{cancelled=true;if(page)page.style.willChange=previous??"";};
      }finally{gl.setRenderTarget(old);}

    },
    warmImpact(gl:T.WebGLRenderer,camera:T.Camera) {
      // A compile alone doesn't submit the hidden cup instances or execute
      // the blur pass. Exercise both in the lens's own private buffers.
      const previous=gl.getRenderTarget();
      const hidden:T.InstancedMesh[]=[];
      const blending=quad.material.blending;
      const source=uniforms.source.value;
      try {
        for(const mesh of close.children){
          if(mesh instanceof T.InstancedMesh && !mesh.visible){
            hidden.push(mesh);
            mesh.visible=true;
          }
        }
        gl.setRenderTarget(layer);
        gl.render(close,camera);
        gl.setRenderTarget(temp);
        uniforms.source.value=layer.texture;
        uniforms.gaussian.value=true;
        uniforms.finish.value=false;
        quad.material.blending=T.NoBlending;
        gl.render(screen,camera);
      } finally {
        for(const mesh of hidden)mesh.visible=false;
        uniforms.source.value=source;
        uniforms.gaussian.value=false;
        uniforms.finish.value=true;
        quad.material.blending=blending;
        gl.setRenderTarget(previous);
      }
    },
    prime(canvas:HTMLCanvasElement){
      const page=canvas.closest("main");
      if(!page || shake)return;
      const overscan=2/Math.min(canvas.clientWidth || 1,canvas.clientHeight || 1)+.002;
      shake=page.animate([[0,0,0],[8,-6,.52],[-6,4,-.38],[4,-3,.24],[-2,2,-.15],[1,-1,.07],[0,0,0]]
        .map(([x,y,r])=>({transform:"translate3d("+x+"px,"+y+"px,0) rotate("+r+"deg) scale("+(1+Math.max(Math.abs(x),Math.abs(y))*overscan)+")"})),{duration:250});
      shake.pause();
    },
    hit(){shake?.play();},
    render(gl:T.WebGLRenderer,camera:T.Camera,scene:T.Scene,trail:T.Vector2,until:number,slide:number){
      const saved=gl.autoClear, old=gl.getRenderTarget(), alpha=gl.getClearAlpha();
      gl.getClearColor(color);
      gl.render(scene,camera);
      gl.autoClear=false;
      try{
        key.position.set(1,2,3).applyQuaternion(camera.quaternion);
        const rack=until>0 && until<.12;
        uniforms.contact.value=-until;
        uniforms.slide.value=slide;
        if(until>0 && !rack && trail.lengthSq()<.000001){
          gl.render(close,camera);
          return;
        }
        const canvas=gl.domElement;
        const scale=Math.min(1,1024/Math.max(canvas.width,canvas.height));
        const w=Math.round(canvas.width*scale),h=Math.round(canvas.height*scale);
        layer.setSize(w,h);
        gl.setClearColor(0,0);
        gl.setRenderTarget(layer);
        gl.clear();
        gl.render(close,camera);
        uniforms.source.value=layer.texture;
        uniforms.gaussian.value=rack;
        if(rack){
          // Separable Gaussian, sigma in CSS pixels, independent of DPR.
          const sigma=19*ease(.12-until,0,.115);
          temp.setSize(w,h);
          gl.setRenderTarget(temp);
          gl.clear();
          quad.material.blending=T.NoBlending;
          uniforms.finish.value=false;
          uniforms.axis.value.set(sigma/canvas.clientWidth,0);
          gl.render(screen,camera);
          uniforms.source.value=temp.texture;
          uniforms.axis.value.set(0,sigma/canvas.clientHeight);
        }else uniforms.axis.value.copy(trail);
        quad.material.blending=T.NormalBlending;
        uniforms.finish.value=true;
        gl.setRenderTarget(old);
        gl.render(screen,camera);
      }finally{
        gl.setRenderTarget(old);
        gl.setClearColor(color,alpha);
        gl.autoClear=saved;
      }
    },
    dispose(){
      shake?.cancel();shake=undefined;
      layer.dispose();temp.dispose();quad.geometry.dispose();quad.material.dispose();
    }
  };
}
