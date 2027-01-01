// Uses the existing unlocked context and SFX bus so pause, mute and volume apply.
export function balloonVoice(ctx:AudioContext,bus:GainNode,noise:AudioBuffer){
  const output=ctx.createGain();
  output.connect(bus);
  const sources:AudioScheduledSourceNode[]=[];
  function oscillator(type:OscillatorType,dest:AudioNode,start:number,end:number){
    const o=ctx.createOscillator();
    o.type=type;o.connect(dest);o.start(start);o.stop(end);sources.push(o);
    return o;
  }
  const start=ctx.currentTime;
  const flap=ctx.createGain(), air=ctx.createGain(), gate=ctx.createGain();
  flap.gain.value=.026;air.gain.value=.26;gate.gain.value=.48;
  flap.connect(gate);air.connect(gate);gate.connect(output);
  const rubber=ctx.createBiquadFilter();
  rubber.type="lowpass";rubber.frequency.value=680;rubber.connect(flap);
  const buzz=oscillator("sawtooth",rubber,start,start+3);
  const flutter=ctx.createGain();
  flutter.gain.value=.4;flutter.connect(gate.gain);
  const pulse=oscillator("square",flutter,start,start+3);
  const pitch=ctx.createGain();
  pitch.gain.value=22;pitch.connect(buzz.frequency);
  oscillator("sine",pitch,start,start+3).frequency.value=39;
  const filter=ctx.createBiquadFilter();
  filter.type="bandpass";filter.Q.value=1.1;filter.connect(air);
  const hiss=ctx.createBufferSource();
  hiss.buffer=noise;hiss.loop=true;hiss.connect(filter);hiss.start();hiss.stop(start+3);
  sources.push(hiss);
  function squeak(at:number,from:number,to:number,dur:number,level:number){
    const gain=ctx.createGain();
    gain.connect(output);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(level,at+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,at+dur);
    const squeal=oscillator("triangle",gain,at,at+dur);
    squeal.frequency.setValueAtTime(from,at);
    squeal.frequency.exponentialRampToValueAtTime(to,at+dur);
    const friction=ctx.createGain();
    friction.gain.value=from*.045;friction.connect(squeal.frequency);
    oscillator("sine",friction,at,at+dur).frequency.value=51;
  }
  let scheduled=false;
  return {
    update(speed:number,until:number){
      if(scheduled)return;
      const now=ctx.currentTime;
      const force=Math.min(1,speed/170);
      filter.frequency.setTargetAtTime(700+force*2900,now,.018);
      buzz.frequency.setTargetAtTime(57+force*142+182*Math.max(0,1-until/.53),now,.013);
      pulse.frequency.setTargetAtTime(7+force*21,now,.016);
      gate.gain.setTargetAtTime(.48+.32*force,now,.016);
      if(until>.055)return;
      scheduled=true;
      const hit=now+Math.max(0,until);
      for(const g of [flap.gain,air.gain])g.setTargetAtTime(0,hit,.004);
      const punch=ctx.createGain();
      punch.connect(output);
      punch.gain.setValueAtTime(.0001,hit);
      punch.gain.linearRampToValueAtTime(.72,hit+.003);
      punch.gain.exponentialRampToValueAtTime(.0001,hit+.24);
      const thump=oscillator("sine",punch,hit,hit+.25);
      thump.frequency.setValueAtTime(106,hit);
      thump.frequency.exponentialRampToValueAtTime(38,hit+.16);
      squeak(hit,1280,325,.126,.13);
      // Short filtered wet transient, followed by five successive cup contacts.
      const smack=ctx.createBufferSource(), tap=ctx.createGain();
      smack.buffer=noise;
      smack.connect(tap);tap.connect(output);
      tap.gain.setValueAtTime(.25,hit);
      tap.gain.exponentialRampToValueAtTime(.0001,hit+.093);
      smack.start(hit);smack.stop(hit+.1);sources.push(smack);
      for(let i=0;i<5;i++)squeak(hit+.06+i*.055,550+i*55,135+i*24,.054,.095);
      squeak(hit+.73,535,920,.19,.064);
      squeak(hit+1.19,815,318,.26,.073);
      squeak(hit+1.59,434,126,.69,.053);
    },
    dispose(){
      const now=ctx.currentTime;
      output.gain.setTargetAtTime(0,now,.004);
      for(const source of sources)source.stop(now+.024);
      window.setTimeout(()=>output.disconnect(),50);
    }
  };
}
