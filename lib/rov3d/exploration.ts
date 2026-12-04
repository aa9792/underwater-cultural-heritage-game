export type SurveyDifficulty = "guided" | "normal" | "expert";
export const oceanSize = 200;

export function wreckLayout(seed:number) {
  const spin=(Math.imul(seed+51,1597334677)>>>0)/4294967296;
  const bearing=24+spin*308;
  const a=bearing*Math.PI/180;
  const distance=82+((Math.imul(seed+7,48271)>>>0)%850)/100;
  const x=Math.sin(a)*distance,z=Math.cos(a)*distance;
  return { x,z,bearing,distance,dx:x,dz:z-43 };
}

const descriptions=["異常碎片","散落船板","陶瓷碎片／疑似船錨","連續船體結構"];
export function trailFor(seed:number,count:number) {
  const wreck=wreckLayout(seed);
  return descriptions.slice(0,count).map((label,index)=>{
    const part=.29+index*.51/Math.max(1,count-1);
    const sway=Math.sin(seed*1.81+index*2.8)*9;
    const x=wreck.x*part+sway,z=wreck.z*part-sway*.56;
    return {x,z,label};
  });
}
