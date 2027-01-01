import * as T from "three";

// The first two axes are fractions of the camera frustum. Depth is in scene units.
// Integrate at 120 Hz so changing display refresh rate doesn't change the path.
const step = 1 / 120;
const bursts = [
  // time, lateral impulse, vertical impulse, depth impulse
  [.17, 3.8, 1.9, -24], [.43, -5.9, -4.4, -42], [.71, -4, 4.3, -113],
  [1.02, 7.3, -.9, -270], [1.26, -2, -5.8, 233], [1.54, -6, 4, -69],
  [1.83, 5.7, -.6, 27]
];

export class AirFlight {
  readonly position = new T.Vector3(0,.29,115);
  readonly velocity = new T.Vector3();
  private tick = 0;
  private pulse = 0;
  private readonly force = new T.Vector3();
  advance(seconds:number) {
    const end = Math.floor(Math.max(0, seconds) / step);
    const p=this.position, v=this.velocity;
    while(this.tick<end){
      const t=++this.tick*step;
      const impulse=bursts[this.pulse];
      if(impulse && t>=impulse[0]){
        v.x+=impulse[1]; v.y+=impulse[2]; v.z+=impulse[3];
        this.pulse++;
      }
      const aim=T.MathUtils.smoothstep(t,2.04,2.48);
      const angle=8.9*t+1.25*Math.sin(6*t)+1.85*t*t;
      const pressure=(1-aim)*(17+13*Math.sin(34*t)*Math.cos(19*t));
      const stiffness=31+8*aim, damping=4.9+4*aim;
      this.force.set(
        pressure*Math.cos(angle)-stiffness*p.x-damping*v.x,
        pressure*Math.sin(angle)-stiffness*(p.y-.15)-damping*v.y,
        18*(99-25*t-p.z)-5*v.z+pressure*5*Math.sin(angle*.72)
      );
      v.addScaledVector(this.force,step);
      p.addScaledVector(v,step);
    }
  }
}

// Keep all material primitives of one arm on the same spring and rotate at its socket.
export function makeWhip(root:T.Group) {
  const arms=root.children.filter(o=>o.name.startsWith("Arm_")).map((o,i)=>({
    o, socket:new T.Vector3(i===0 || (i>=2 && i<=4) ? .16 : -.16,-.14,0),
    rest:o.position.clone(), rotation:o.quaternion.clone(),
    angle:new T.Vector2(), rate:new T.Vector2(), stiffness:91+i*13
  }));
  const bend=new T.Quaternion(), euler=new T.Euler();
  const offset=new T.Vector3(), local=new T.Vector3(), inverse=new T.Quaternion();
  return {
    resetPose(){
      for(const a of arms){
        a.o.position.copy(a.rest);
        a.o.quaternion.copy(a.rotation);
      }
    },
    apply(velocity:T.Vector3,delta:number,weight:number){
      local.copy(velocity).applyQuaternion(inverse.copy(root.quaternion).invert()).multiplyScalar(.007);
      local.clampLength(0,.94);
      for(const a of arms){
        const {angle,rate,stiffness:k,o,socket}=a;
        for(let left=delta;left>0;left-=step){
          const h=Math.min(step,left);
          rate.x+=((local.z*weight-angle.x)*k-rate.x*9)*h;
          rate.y+=((-local.x*weight-angle.y)*k-rate.y*9)*h;
          angle.addScaledVector(rate,h);
        }
        bend.setFromEuler(euler.set(angle.x,0,angle.y));
        offset.copy(o.position).sub(socket).applyQuaternion(bend);
        o.position.copy(socket).add(offset);
        o.quaternion.premultiply(bend);
      }
    }
  };
}

export function makeExhaust(scene:T.Scene){
  const count=96;
  const pos=new T.BufferAttribute(new Float32Array(count*3),3);
  const ages=new T.BufferAttribute(new Float32Array(count).fill(1),1);
  const ends=new T.BufferAttribute(new Float32Array(count*6),3);
  const cloud=new T.BufferGeometry(), lines=new T.BufferGeometry();
  cloud.setAttribute("position",pos); cloud.setAttribute("age",ages);
  lines.setAttribute("position",ends);
  const puffs=new T.Points(cloud,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`attribute float age; varying float life;
      void main(){
        life=age;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((.3+age)*2600./max(1.,-p.z),2.,82.);
      }`,
    fragmentShader:`varying float life;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float density=exp(-4.*dot(p,p))*(1.-life)*(1.-life);
        gl_FragColor=vec4(.79,.92,1.,density*.29);
      }`
  }));
  const streaks=new T.LineSegments(lines,new T.LineBasicMaterial({
    transparent:true,depthWrite:false,opacity:.37,color:0xd8f7ff
  }));
  const nozzle=new T.Mesh(new T.CylinderGeometry(.12,.18,.29,12),
    new T.MeshStandardMaterial({color:0xfb919d,roughness:.36}));
  puffs.frustumCulled=streaks.frustumCulled=false;
  scene.add(puffs,streaks,nozzle);
  const particles=Array.from({length:count},()=>({p:new T.Vector3(),v:new T.Vector3(),life:1}));
  const direction=new T.Vector3(), origin=new T.Vector3(), up=new T.Vector3(0,1,0);
  let next=0,carry=0;
  return {
    update(actor:T.Group,velocity:T.Vector3,dt:number,t:number,active:boolean){
      const speed=velocity.length();
      nozzle.visible=active && speed>.01;
      if(nozzle.visible){
        direction.copy(velocity).normalize().negate();
        const flutter=Math.sin(t*179)*.12+Math.sin(t*257)*.055;
        nozzle.quaternion.setFromUnitVectors(up,direction);
        nozzle.rotateZ(flutter);
        nozzle.scale.setScalar(actor.scale.x*(1+flutter));
        nozzle.position.set(0,-.19,.035).applyMatrix4(actor.matrixWorld);
        origin.copy(up).applyQuaternion(nozzle.quaternion).multiplyScalar(.145*nozzle.scale.y).add(nozzle.position);
        carry+=dt*260;
        while(carry>=1){
          carry--;
          const particle=particles[next++%count];
          particle.life=0;
          particle.v.copy(direction).multiplyScalar(86+Math.min(95,speed*.54)+19*Math.sin(next*13));
          particle.p.copy(origin).addScaledVector(particle.v,carry/260-dt);
        }
      }
      let live=false;
      for(let i=0;i<count;i++){
        const a=particles[i];
        if(a.life>=1)continue;
        a.life=Math.min(1,a.life+dt/.245);
        live=true;
        a.p.addScaledVector(a.v,dt);
        pos.setXYZ(i,a.p.x,a.p.y,a.p.z);
        ages.setX(i,a.life);
        const length=(i%3===0 ? .024 : 0)*(1-a.life);
        ends.setXYZ(2*i,a.p.x,a.p.y,a.p.z);
        ends.setXYZ(2*i+1,a.p.x-a.v.x*length,a.p.y-a.v.y*length,a.p.z-a.v.z*length);
      }
      puffs.visible=streaks.visible=live;
      pos.needsUpdate=ages.needsUpdate=ends.needsUpdate=true;
    },
    dispose(){
      for(const object of [puffs,streaks,nozzle]){
        object.geometry.dispose(); object.material.dispose();
      }
    }
  };
}
