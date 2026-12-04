export type SonarRange=25|50|100;
export type Echo={angle:number;distance:number;strength:number};
export function scanSonar(range:SonarRange,trace:(angle:number)=>number|null|number[]):Echo[]{
  const echoes:Echo[]=[];
  for(let degrees=-60;degrees<=60;degrees+=2){
    const angle=degrees*Math.PI/180;
    const returns=trace(angle);
    const distances=(Array.isArray(returns)?returns:returns===null?[]:[returns]).sort((a,b)=>a-b);
    let last=-Infinity;
    for(const distance of distances){
      if(distance<=0||distance>range||distance-last<1.3)continue;
      echoes.push({angle,distance,strength:Math.exp(-distance/(range*.74))});
      last=distance;
    }
  }
  return echoes;
}
