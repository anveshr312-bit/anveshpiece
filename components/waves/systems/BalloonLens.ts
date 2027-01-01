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
    contact:{value:-1},gaussian:{value:false},finish:{value:true}
  };
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform sampler2D source;
      uniform vec2 axis;
      uniform bool gaussian,finish;
      uniform float contact;
      // Each contact leaves a broken wet edge, then a tapered drag mark.
      float cup(vec2 p,float radius,float drag){
        vec2 q=p/radius;
        float r=length(q);
        float wet=exp(-94.*(r-.85)*(r-.85))*(.57+.4*sin(q.x*5.+q.y*3.));
        float tail=exp(-14.*q.x*q.x)*smoothstep(-drag-.2,-drag+.2,q.y)*(1.-smoothstep(-.45,0.,q.y));
        return wet+.43*tail;
      }
      void main(){
        vec4 c=vec4(0.);
        if(contact>=0.){
          // Extend the mantle across the glass until the hull transfer finishes.
          float press=1.-smoothstep(.19,.56,contact);
          vec4 skin=texture2D(source,vec2(.5,.62)+(v-.5)*.12);
          c=texture2D(source,v);
          c.rgb+=(1.-c.a)*press*skin.rgb/max(.001,skin.a);
          c.a+=press*(1.-c.a);
          vec2 p=(v-vec2(.5,.49))/vec2(.29,.205);
          vec2 wetPos=p;
          p+=.017*sin(p.yx*16.)+.023*cos(p.yx*9.);
          float r=length(p);
          float rim=exp(-110.*(r-.87)*(r-.87));
          float spec=exp(-dot((p-vec2(-.38,.72))*vec2(3.,6.),(p-vec2(-.38,.72))*vec2(3.,6.)));
          float shine=(.52*rim*smoothstep(.05,1.,p.y-p.x)+.86*spec)
            *(1.-smoothstep(.025,.38,contact));
          float fog=(.084*rim+.092*(1.-smoothstep(.3,1.,r)))*(.73+.27*sin(5.*p.x+3.*p.y))
            *smoothstep(0.,.23,contact)*(1.-smoothstep(1.51,2.74,contact));
          float fade=smoothstep(.05,.12,contact)*(1.-smoothstep(1.49,2.78,contact));
          float drag=1.15*smoothstep(.7,.94,contact)+1.4*smoothstep(1.19,1.58,contact);
          float prints=0.;
          for(int i=0;i<5;i++){
            float u=float(i);
            float age=contact-.06-u*.055;
            float pop=smoothstep(0.,.04,age);
            float stretch=1.+.28*exp(-max(0.,age)*12.)*sin(age*49.);
            vec2 q=vec2(.45+.225*u+.12*pop,-.73-.145*u-.065*sin(4.*u));
            prints+=pop*cup(wetPos-q,(.22-.016*u)*stretch,drag);
            prints+=pop*cup(wetPos-vec2(-q.x,q.y+.1*cos(u)),(.18-.012*u)*stretch,drag*.7);
          }
          float bead=cup(wetPos-vec2(-.76,.11-.32*contact*contact),.049,.05);
          float a=min(1.,shine+fog+fade*(.73*prints+.52*bead));
          c=mix(c,vec4(.88,.97,1.,1.),a);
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
    prime(canvas:HTMLCanvasElement){
      const page=canvas.closest("main");
      if(!page || shake)return;
      const overscan=2/Math.min(canvas.clientWidth || 1,canvas.clientHeight || 1)+.002;
      shake=page.animate([[0,0,0],[8,-6,.52],[-6,4,-.38],[4,-3,.24],[-2,2,-.15],[1,-1,.07],[0,0,0]]
        .map(([x,y,r])=>({transform:"translate3d("+x+"px,"+y+"px,0) rotate("+r+"deg) scale("+(1+Math.max(Math.abs(x),Math.abs(y))*overscan)+")"})),{duration:250});
      shake.pause();
    },
    hit(){shake?.play();},
    render(gl:T.WebGLRenderer,camera:T.Camera,scene:T.Scene,trail:T.Vector2,until:number){
      const saved=gl.autoClear, old=gl.getRenderTarget(), alpha=gl.getClearAlpha();
      gl.getClearColor(color);
      gl.render(scene,camera);
      gl.autoClear=false;
      try{
        key.position.set(1,2,3).applyQuaternion(camera.quaternion);
        const rack=until>0 && until<.12;
        uniforms.contact.value=-until;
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
