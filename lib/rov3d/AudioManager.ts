export const defaultMix={musicEnabled:true,music:.75,ambient:.45,effects:.55,muted:false};
export type AudioMix=typeof defaultMix;
export function readMix():AudioMix {
  try {
    const saved=JSON.parse(localStorage.getItem("rov-audio-v2")??"null");
    const legacy=saved??JSON.parse(localStorage.getItem("rov-audio-v1")??"{}");
    const level=(key:"music"|"ambient"|"effects")=> typeof legacy[key]==="number"&&(saved||key!=="music"||legacy[key]!==.32)?Math.max(0,Math.min(1,legacy[key])):defaultMix[key];
    return {music:level("music"),ambient:level("ambient"),effects:level("effects"),
      musicEnabled:legacy.musicEnabled!==false,muted:legacy.muted===true};
  } catch {return defaultMix;}
}

export class AudioManager {
  private readonly context=new AudioContext();
  private readonly master=this.context.createGain();
  // The former music controls now set the motor channel; saved levels still apply.
  private readonly propulsion=this.context.createGain();
  private readonly ambient=this.context.createGain();
  private readonly effects=this.context.createGain();
  private readonly motor=this.context.createOscillator();
  private readonly blade=this.context.createOscillator();
  private readonly motorGain=this.context.createGain();
  private readonly wash=this.context.createBiquadFilter();
  private readonly washGain=this.context.createGain();
  private readonly currentFilter=this.context.createBiquadFilter();
  constructor(mix:AudioMix){
    const c=this.context;
    this.master.gain.value=0;
    this.master.connect(c.destination);
    [this.propulsion,this.ambient,this.effects].forEach(g=>g.connect(this.master));
    const water=c.createBuffer(1,c.sampleRate*4,c.sampleRate);
    const noise=water.getChannelData(0);
    let low=0;
    for(let i=0;i<noise.length;i++){low=.985*low+(Math.random()*2-1)*.015;noise[i]=low*.45;}
    const flow=c.createBufferSource();flow.buffer=water;flow.loop=true;
    this.currentFilter.type="lowpass";this.currentFilter.frequency.value=170;
    flow.connect(this.currentFilter).connect(this.ambient);
    this.wash.type="bandpass";this.wash.frequency.value=290;this.wash.Q.value=.8;
    this.washGain.gain.value=.09;
    flow.connect(this.wash).connect(this.washGain).connect(this.propulsion);flow.start();
    const distant=c.createOscillator(), distantGain=c.createGain();
    distant.frequency.value=27;distantGain.gain.value=.025;
    distant.connect(distantGain).connect(this.ambient);distant.start();
    this.motor.setPeriodicWave(c.createPeriodicWave(
      new Float32Array(5),new Float32Array([0,1,.48,.22,.1])));
    this.motor.frequency.value=96;this.motorGain.gain.value=.045;
    this.motor.connect(this.motorGain).connect(this.propulsion);this.motor.start();
    const bladeGain=c.createGain();
    bladeGain.gain.value=.25;this.blade.frequency.value=196;
    this.blade.connect(bladeGain).connect(this.motorGain);this.blade.start();
    this.apply(mix);
  }
  get running(){return this.context.state==="running";}
  get onStateChange(){return this.context.onstatechange;}
  set onStateChange(listener: AudioContext["onstatechange"]){this.context.onstatechange=listener;}
  resume(){return this.context.resume();}
  apply(mix:AudioMix) {
    const t=this.context.currentTime;
    this.master.gain.setTargetAtTime(mix.muted?0:.72,t,.07);
    this.propulsion.gain.setTargetAtTime(mix.musicEnabled?mix.music:0,t,.09);
    this.ambient.gain.setTargetAtTime(mix.ambient,t,.08);
    this.effects.gain.setTargetAtTime(mix.effects,t,.06);
  }
  motion(speed:number,current=.2){
    const t=this.context.currentTime;
    const rpm=96+speed*104;
    this.motor.frequency.setTargetAtTime(rpm,t,.22);
    this.blade.frequency.setTargetAtTime(rpm*2+4,t,.23);
    this.motorGain.gain.setTargetAtTime(.045+speed*.13,t,.24);
    this.wash.frequency.setTargetAtTime(290+speed*480,t,.22);
    this.washGain.gain.setTargetAtTime(.09+speed*.9,t,.24);
    this.currentFilter.frequency.setTargetAtTime(130+current*190+speed*100,t,.25);
  }
  event(type:"ping"|"echo"|"impact"|"warning"|"discovery"|"photo"|"complete",delay=0,strength=1){
    const c=this.context;
    if(c.state!=="running")return;
    const banks={ping:[880],echo:[480],impact:[70],warning:[270,210],discovery:[330,440,550],photo:[1450,980],complete:[330,416,495,660]};
    banks[type].forEach((frequency,index)=>{
      const start=c.currentTime+delay+index*.115,length=type==="echo"?.14:type==="photo"?.065:.21;
      const o=c.createOscillator(),g=c.createGain();
      o.type=type==="impact"?"triangle":"sine";
      o.frequency.setValueAtTime(frequency,start);
      o.frequency.exponentialRampToValueAtTime(frequency*(type==="ping"?.69:.91),start+length);
      g.gain.setValueAtTime(.001,start);
      g.gain.exponentialRampToValueAtTime(Math.max(.002,.18*strength),start+.012);
      g.gain.exponentialRampToValueAtTime(.001,start+length);
      o.connect(g).connect(this.effects);o.start(start);o.stop(start+length);
      o.onended=()=>{o.disconnect();g.disconnect();};
    });
  }
  dispose(){void this.context.close().catch(()=>{});}
}
