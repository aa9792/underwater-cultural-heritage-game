export const defaultMix={musicEnabled:true,music:.32,ambient:.45,effects:.55,muted:false};
export type AudioMix=typeof defaultMix;
export function readMix():AudioMix {
  try {
    const saved=JSON.parse(localStorage.getItem("rov-audio-v1")??"{}");
    const level=(key:"music"|"ambient"|"effects")=> typeof saved[key]==="number"?Math.max(0,Math.min(1,saved[key])):defaultMix[key];
    return {music:level("music"),ambient:level("ambient"),effects:level("effects"),
      musicEnabled:saved.musicEnabled!==false,muted:saved.muted===true};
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
    this.master.connect(c.destination);
    [this.music,this.ambient,this.effects].forEach(g=>g.connect(this.master));
    // Original synthesized pad. Integer cycles share a seamless 16-second phrase.
    const duration=16;
    const music=c.createBuffer(1,c.sampleRate*duration,c.sampleRate);
    const samples=music.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const t=i/c.sampleRate,u=t/duration;
      samples[i]=([36.75,55.125,73.5,110.25].reduce((sum,h,j)=>
        sum+Math.sin(2*Math.PI*h*t+Math.sin(2*Math.PI*u)*.4)*(.55+.35*Math.cos(2*Math.PI*u*(j%2+1)+j))/(j+2),0))*.12;
    }
    const pad=c.createBufferSource();pad.buffer=music;pad.loop=true;pad.connect(this.music);pad.start();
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
    this.apply(mix);void c.resume().catch(()=>{});
  }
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
