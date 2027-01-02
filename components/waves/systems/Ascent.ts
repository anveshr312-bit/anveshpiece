import { MathUtils } from "three";

export const ASCENT_SECONDS = 7.6;
export const FIRE = .645;
// A ballistic kick, sustained lift and a coast through the last cloud deck.
export function liftAt(seconds: number) {
  const t = Math.max(0, seconds - FIRE);
  const coast = Math.max(0, t - 5.15);
  return 44*t - 20*coast*coast;
}

// Keep the original vortex shader's clock, compressing only the wind-up.
export function streamPhase(u:number) {
  const t = u*ASCENT_SECONDS;
  return t<FIRE ? .31*t/FIRE : .31+.69*(t-FIRE)/(ASCENT_SECONDS-FIRE);
}

// Four vertical contact constraints in the Merry's local frame (+Z bow).
// Distances are world units, forces per unit hull mass. Integrating to an
// integer tick makes the shot reproducible across variable render rates.
const probes=[[0,3.2],[0,-3.2],[-1.26,0],[1.26,0]];
const dt=1/120;
const smooth=MathUtils.smoothstep;
function head(t:number){
  const age=Math.max(0,t-FIRE);
  const stall=smooth(t,3.52,3.76)*(1-smooth(t,3.85,4.35));
  return liftAt(t)-1.65*smooth(t,0,.58)-6*stall
    +2.1*smooth(age,0,.08)*(1-smooth(age,.08,.45))
    -10*smooth(t,6.51,7.4);
}
export class StreamBody {
  tick=0; y=0; v=0; pitch=0; roll=0; pitchRate=0; rollRate=0;
  water=0; load=0; spray=0; eye=0; eyeSpeed=0;
  advance(seconds:number){
    const target=Math.round(seconds/dt);
    if(target<this.tick)Object.assign(this,new StreamBody());
    while(this.tick<target)this.step(++this.tick*dt);
  }
  private step(t:number){
    const surface=head(t), flow=(surface-this.water)/dt;
    this.water=surface;
    const force=smooth(t,FIRE,.94)*(1-smooth(t,5.8,6.54));
    const slope=force*(.71-.48*smooth(t,3.18,3.78)+.21*smooth(t,4.1,4.75));
    let lift=0, pitchTorque=0, rollTorque=0;
    for(const [x,z] of probes){
      // Oblique jet loads the bow first. Cross-flow varies over the crest.
      const eddy=.26*force*Math.sin(t*7.3+x*.89+z*.37);
      const depth=surface+z*slope+eddy-this.y+z*Math.sin(this.pitch)-x*Math.sin(this.roll)+.36;
      if(depth<=0)continue;
      const relative=flow-this.v+this.pitchRate*z-this.rollRate*x;
      const jetBias=1+z*.062*smooth(t,FIRE,FIRE+.04)*(1-smooth(t,FIRE+.04,.8));
      const reaction=MathUtils.clamp(depth*108+relative*15,0,960)*.25*jetBias;
      lift+=reaction;
      pitchTorque-=z*reaction;
      rollTorque+=x*reaction;
    }
    const accel=lift-38-.035*this.v;
    this.v+=accel*dt;
    this.y+=this.v*dt;
    this.pitchRate+=(pitchTorque/6.4-3.2*this.pitchRate)*dt;
    this.rollRate+=(rollTorque/1.5-3.8*this.rollRate)*dt;
    this.pitch=MathUtils.clamp(this.pitch+dt*this.pitchRate,-1.19,.54);
    this.roll=MathUtils.clamp(this.roll+dt*this.rollRate,-.55,.55);
    this.load+=(MathUtils.clamp(accel/90,-1,3)-this.load)*.12;
    this.spray=Math.max(this.spray*.94,MathUtils.clamp(lift/180,0,1));
    const w=5.6+9*smooth(t,3.1,5.5);
    this.eyeSpeed+=dt*(w*w*(this.y-this.eye)-1.94*w*this.eyeSpeed);
    this.eye+=this.eyeSpeed*dt;
  }
}
// White Sea coordinates are in native hull units. Continue the downward
// momentum through contact with a dissipative cloud bed.
export function cloudLanding(seconds:number,velocity:number){
  const t=Math.min(seconds,1.6);
  const speed=Math.max(2.6,-velocity*.19);
  const drop=.38;
  if(t<drop)return 1.21*(1-t*t/(drop*drop));
  const impact=t-drop;
  return -speed*.115*Math.sin(impact*9)*Math.exp(-impact*4.1);
}
export const streamBody=new StreamBody();
