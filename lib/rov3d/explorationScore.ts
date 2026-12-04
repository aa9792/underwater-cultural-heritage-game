// Original eight-bar score: Dm(add9) – Bbmaj7 – Fmaj7 – C(add9).
const sampleRate=22050;
const beat=60/72;
const chords=[
  [50,57,62,64,65], [46,53,57,60,62], [53,60,64,65,69], [48,55,60,62,64],
  [50,57,62,64,65], [46,53,57,60,62], [53,60,64,65,69], [48,55,60,62,64],
];
const melody=[
  [[0,69,1.35],[1.5,76,.5],[2,77,1],[3.5,76,.5]],
  [[0,74,1.5],[2,69,.5],[2.75,72,1]],
  [[0,69,1],[1.5,72,.5],[2,76,1.6]],
  [[0,74,1],[1.5,72,.5],[2,67,1.5]],
  [[0,69,1.35],[1.5,76,.5],[2,77,1],[3.5,81,.5]],
  [[0,77,1],[1.5,76,.5],[2,74,1.65]],
  [[0,72,.6],[.75,76,.55],[1.5,77,1],[3,76,.75]],
  [[0,74,1.25],[1.5,72,.55],[2.5,67,1.1]],
];

export function renderExplorationScore(){
  const length=Math.round(chords.length*4*beat*sampleRate);
  const left=new Float32Array(length),right=new Float32Array(length);
  function note(at:number,midi:number,duration:number,gain:number,pan:number,voice:"bell"|"pluck"|"pad"|"pulse"){
    const start=Math.round(at*beat*sampleRate), hold=duration*beat;
    const lead=voice==="bell", pad=voice==="pad", pulse=voice==="pulse";
    const attack=pad?.66:lead?.022:.013, release=pad?.8:lead?.72:.27;
    const cycles=2*Math.PI*440*2**((midi-69)/12);
    const echo=Math.round(.31*sampleRate);
    const l=Math.sqrt((1-pan)/2),r=Math.sqrt((1+pan)/2);
    for(let i=0;i<Math.ceil((hold+release)*sampleRate);i++){
      const t=i/sampleRate, phase=cycles*t;
      const envelope=Math.min(1,t/attack)*Math.exp(-t*(pad?.09:pulse?7:lead?1.45:3.5))*Math.max(0,1-Math.max(0,t-hold)/release)**2;
      const wave=Math.sin(phase)+(pad?.18:lead?.32:.27)*Math.sin(phase*2)+(lead?.17:pad?.08:.10)*Math.sin(phase*(lead?3.006:3));
      const sample=gain*wave*envelope, index=(start+i)%length;
      left[index]+=sample*l;right[index]+=sample*r;
      if(lead){
        left[(index+echo)%length]+=sample*.16;
        right[(index+2*echo)%length]+=sample*.12;
      }
    }
  }
  chords.forEach((chord,bar)=>{
    const start=bar*4;
    chord.slice(1).forEach((midi,i)=>note(start,midi,3.7,.052,(i-1.5)*.26,"pad"));
    [0,2.5].forEach(offset=>note(start+offset,chord[0],.75,.12,0,"pulse"));
    [1,2,3,4,2,3,1,3].forEach((index,i)=>note(start+i*.5,chord[index]+12,.31,i%2===0?.09:.058,i%2===0?-.42:.42,"pluck"));
    melody[bar].forEach(([offset,midi,duration])=>note(start+offset,midi,duration,.27,.07,"bell"));
  });
  return {sampleRate,left,right};
}
