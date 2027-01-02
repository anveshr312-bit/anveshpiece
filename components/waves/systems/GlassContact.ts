import * as T from "three";

// The nearest complete sucker on Arm 01 consists of two indexed surfaces.
// Reuse its authored lip, well and materials without cloning the arm morphs.
export function glassContact(actor:T.Group,scene:T.Scene){
  const anchor=new T.Vector3(.3395,.3615,.115);
  const v=new T.Vector3(),pose=new T.Object3D(),pieces:T.InstancedMesh[]=[];
  const arm=actor.children.find(o=>o.name.startsWith("Arm_01") || o.name.startsWith("Arm 01"));
  (arm??actor.children[13])?.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh) || !/^(Pearl cups|Cup wells)$/.test(mesh.material.name))return;
    const {index,attributes}=mesh.geometry;
    const points:number[]=[],normals:number[]=[];
    for(let i=0;i<index.count;i+=3){
      const tri=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      if(!tri.every(k=>v.fromBufferAttribute(attributes.position,k).distanceToSquared(anchor)<.019**2))continue;
      for(const k of tri){
        v.fromBufferAttribute(attributes.position,k).sub(anchor);
        points.push(v.x,v.y,v.z);
        v.fromBufferAttribute(attributes.normal,k);
        normals.push(v.x,v.y,v.z);
      }
    }
    if(points.length===0)return;
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
    geo.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
    geo.rotateX(-.48);
    const material=mesh.material.clone();
    material.side=T.DoubleSide;
    material.roughness=.34;
    const instances=new T.InstancedMesh(geo,material,10);
    instances.frustumCulled=false;
    instances.visible=false;
    pieces.push(instances);
    scene.add(instances);
  });
  const ease=T.MathUtils.smoothstep;
  const local=new T.Matrix4();
  return {
    update(cam:T.PerspectiveCamera,time:number,slide:number){
      const visible=time>=.05 && time<1.14;
      for(const mesh of pieces)mesh.visible=visible;
      if(!visible)return;
      const z=1.8,half=z*Math.tan(cam.fov*Math.PI/360);
      for(let i=0;i<10;i++){
        const j=i>>1,side=i%2?1:-1;
        const t=time-.06-j*.055;
        const press=ease(t,0,.06);
        const pull=ease(time,.76-j*.018,1.04-j*.025);
        const r=half*(7.35-.58*j)*ease(t,-.035,.028)*(1-pull);
        pose.position.set(side*half*(.53+.119*j+.08*press)*Math.min(cam.aspect,1.2),
          half*(-.4-.081*j+.04*side-3.95*slide-.48*pull),-z-.21*(1-press));
        pose.rotation.set(.42*(1-press),side*(.35-.22*press),side*j*.15);
        pose.scale.set(r*(1+.22*press),r*(1-.18*press+.37*pull),r*(1-.62*press));
        pose.updateMatrix();
        local.multiplyMatrices(cam.matrixWorld,pose.matrix);
        for(const mesh of pieces)mesh.setMatrixAt(i,local);
      }
      for(const mesh of pieces)mesh.instanceMatrix.needsUpdate=true;
    },
    dispose(){
      for(const mesh of pieces){
        mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
    }
  };
}
