import type { Echo, SonarRange } from "../../lib/rov3d/sonar";

export type SonarScan={echoes:Echo[];range:SonarRange;heading:number;x:number;z:number;sequence:number};
export function SonarPanel({scan,range,heading,x,z,onPing,onRange}:{
  scan:SonarScan|null;range:SonarRange;heading:number;x:number;z:number;
  onPing:()=>void;onRange:(range:SonarRange)=>void;
}){
  const scale=190/(scan?.range??range);
  return <section className="rov-sonar">
    <p>ROV 東 {x.toFixed(1)} m · 北 {z.toFixed(1)} m · 航向 {heading}°</p>
    <svg viewBox="0 0 380 220" role="img" aria-label="聲納扇形與實際物件回波，前方零度">
      <path d="M190 207 L25.5 112 A190 190 0 0 1 354.5 112 Z" fill="#083b36" stroke="#599a84"/>
      {[.25,.5,.75,1].map(f=>{
        const r=190*f;
        return <g key={f}><path d={`M${190-r*.866} ${207-r*.5} A${r} ${r} 0 0 1 ${190+r*.866} ${207-r*.5}`} fill="none" stroke="#276e61"/>
          <text x={195} y={205-r} fill="#99d0b7" fontSize="10">{Math.round(f*(scan?.range??range))} m</text></g>;
      })}
      <path d="M190 207 V17" stroke="#529680" strokeDasharray="3 4"/>
      {Array.from({length:55},(_,i)=>{
        const a=Math.sin(i*16.4)*1.04,r=20+(i*43.17)%169;
        return <circle key={i} cx={190+Math.sin(a)*r} cy={207-Math.cos(a)*r} r=".7" fill="#8adba0" opacity=".16"/>;
      })}
      {scan?.echoes.map((echo,i)=><circle key={i} cx={190+Math.sin(echo.angle)*echo.distance*scale} cy={207-Math.cos(echo.angle)*echo.distance*scale}
        r={1.3+echo.strength*2.1} fill="#c9ff83" opacity={Math.min(1,.3+echo.strength)}/>)}
      {scan&&<path key={scan.sequence} className="rov-sonar-sweep" d="M190 207 V17" stroke="#c9ff83"/>}
      <circle cx="190" cy="207" r="4" fill="#d4fff2"/>
    </svg>
    <label>掃描距離 <select value={range} onChange={e=>onRange(Number(e.target.value) as SonarRange)}>{[25,50,100].map(n=><option key={n} value={n}>{n} 公尺</option>)}</select></label>{" "}
    <button type="button" onClick={onPing}>發射聲納</button>
    <p>{scan?`上次掃描：航向 ${scan.heading}° · 東 ${scan.x.toFixed(1)} m、北 ${scan.z.toFixed(1)} m`:"發射聲納以取得前方回波。"}</p>
  </section>;
}
