import { renderExplorationScore } from "./explorationScore";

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
  private readonly music=this.context.createGain();
  private readonly ambient=this.context.createGain();
  private readonly effects=this.context.createGain();
  private readonly motor=this.context.createOscillator();
  private readonly motorGain=this.context.createGain();
  private readonly currentFilter=this.context.createBiquadFilter();
  constructor(mix:AudioMix){
    const c=this.context;
    this.master.gain.value=0;
    this.master.connect(c.destination);
    [this.music,this.ambient,this.effects].forEach(g=>g.connect(this.master));
    const {sampleRate,left,right}=renderExplorationScore();
    const music=c.createBuffer(2,left.length,sampleRate);
    music.getChannelData(0).set(left);
    music.getChannelData(1).set(right);
    const score=c.createBufferSource();score.buffer=music;score.loop=true;score.connect(this.music);score.start();
    const water=c.createBuffer(1,c.sampleRate*4,c.sampleRate);
    const noise=water.getChannelData(0);
    let low=0;
    for(let i=0;i<noise.length;i++){low=.985*low+(Math.random()*2-1)*.015;noise[i]=low*.45;}
    const flow=c.createBufferSource();flow.buffer=water;flow.loop=true;
    this.currentFilter.type="lowpass";this.currentFilter.frequency.value=170;
    flow.connect(this.currentFilter).connect(this.ambient);flow.start();
    const distant=c.createOscillator(), distantGain=c.createGain();
    distant.frequency.value=27;distantGain.gain.value=.025;
    distant.connect(distantGain).connect(this.ambient);distant.start();
    this.motor.type="triangle";this.motor.frequency.value=40;this.motorGain.gain.value=.027;
    this.motor.connect(this.motorGain).connect(this.ambient);this.motor.start();
    this.apply(mix);
  }
  get running(){return this.context.state==="running";}
  get onStateChange(){return this.context.onstatechange;}
  set onStateChange(listener: AudioContext["onstatechange"]){this.context.onstatechange=listener;}
  resume(){return this.context.resume();}
  apply(mix:AudioMix) {
    const t=this.context.currentTime;
    this.master.gain.setTargetAtTime(mix.muted?0:.72,t,.07);
    this.music.gain.setTargetAtTime(mix.musicEnabled?mix.music:0,t,.09);
    this.ambient.gain.setTargetAtTime(mix.ambient,t,.08);
    this.effects.gain.setTargetAtTime(mix.effects,t,.06);
  }
  motion(speed:number,current=.2){
    const t=this.context.currentTime;
    this.motor.frequency.setTargetAtTime(39+speed*38,t,.22);
    this.motorGain.gain.setTargetAtTime(.026+speed*.052,t,.24);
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
