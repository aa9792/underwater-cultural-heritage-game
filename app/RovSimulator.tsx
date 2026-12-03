"use client";

import { useEffect, useRef, useState } from "react";

const zones = [
  ["姑婆嶼｜淺色沙丘", 65, 19, 48, [1, 4]],
  ["澎湖外海｜玄武岩礁", 305, 23, 54, [0, 5]],
  ["綠島外海｜珊瑚礁坡", 125, 28, 58, [2, 3]],
  ["澎湖暗礁｜礫石槽", 245, 21, 60, [1, 5]],
  ["東引海域｜低能見岩坡", 35, 30, 48, [0, 4]],
  ["將軍澳嶼｜沙紋與礁脊", 165, 25, 57, [2, 4]],
] as const;
const R = Math.PI / 180;
const cells = ["A1", "A2", "A3", "B1", "B2", "B3"];
const clues = [
  ["船板", "銅水龍頭"], ["舷窗框", "青花瓷碗"], ["玻璃杯", "磚瓦"],
  ["砲彈", "弧形銅片"], ["龍紋銅罐", "門字形船件"], ["青花碗", "乾隆通寶"],
] as const;
type Position = { x: number; z: number; depth: number; yaw: number };
type Shot = { cell: string; png: string };
type AxisBinding = { index: number; center: number; sign: number };
const calibrationSteps = ["左搖桿往右", "左搖桿往前", "右搖桿往下"];

export default function RovSimulator({ onComplete }: { onComplete?: (zone: string) => void }) {
  const [zone, setZone] = useState(-1);
  const [light, setLight] = useState(false);
  const [hud, setHud] = useState({ depth: 0, heading: 0, warning: "" });
  const [hint, setHint] = useState(0);
  const [message, setMessage] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [calibration, setCalibration] = useState<{ center: number[]; bindings: AxisBinding[]; id: string } | null>(null);
  const [controllerStatus, setControllerStatus] = useState("尚未讀到手把");
  const mapping = useRef<{ id: string; bindings: AxisBinding[] } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const position = useRef<Position>({ x: 0, z: 0, depth: 0, yaw: 0 });
  const aim = useRef<{ cell: string; distance: number } | null>(null);
  const keys = useRef(new Set<string>());
  const stick = useRef({ x: 0, y: 0 });
  const lamp = useRef(false);
  const gamepadActions = useRef({ photo: false, light: false });
  const photoAction = useRef<() => void>(() => {});
  const area = zones[zone];

  function calibrate() {
    const pad = navigator.getGamepads?.().find(Boolean);
    if (!pad) {
      setMessage("網頁尚未讀到手把。點一下此頁，再按手把任一按鍵。");
      return;
    }
    if (!calibration || calibration.id !== pad.id) {
      setCalibration({ center: [...pad.axes], bindings: [], id: pad.id });
      setMessage("已記錄中央位置。依照下方提示操作。");
      return;
    }
    const candidates = pad.axes
      .map((value, index) => ({ index, center: calibration.center[index] ?? 0, delta: value - (calibration.center[index] ?? 0) }))
      .filter(axis => !calibration.bindings.some(binding => binding.index === axis.index))
      .sort((a,b) => Math.abs(b.delta) - Math.abs(a.delta));
    const axis = candidates[0];
    if (!axis || Math.abs(axis.delta) < .45) {
      setMessage("請將指定搖桿推到底並保持，再用滑鼠按「記錄這個方向」。");
      return;
    }
    const bindings = [...calibration.bindings, { index: axis.index, center: axis.center, sign: Math.sign(axis.delta) }];
    if (bindings.length === calibrationSteps.length) {
      mapping.current = { id: pad.id, bindings };
      setCalibration(null);
      setMessage("校正完成。回到水面畫面，右搖桿往下推，確認水深增加。");
    } else {
      setCalibration({ ...calibration, bindings });
      setMessage("已記錄。放開上一個搖桿，再操作下一個方向。");
    }
  }

  function launch(index: number) {
    position.current = { x: 0, z: 0, depth: 0, yaw: 0 };
    keys.current.clear();
    stick.current = { x: 0, y: 0 };
    lamp.current = false;
    aim.current = null;
    setLight(false);
    setHint(0);
    setShots([]);
    setMessage("");
    setZone(index);
  }

  function toggleLight() {
    lamp.current = !lamp.current;
    setLight(lamp.current);
  }

  photoAction.current = () => {
    if (!lamp.current) { setMessage("海床太暗，先打開探照燈。"); return; }
    const target = aim.current;
    if (!target || target.distance > 9) { setMessage("目標太遠或未對準。慢速靠近探方，把有文物的格子移到準星中央。"); return; }
    if (target.distance < 2) { setMessage("距離太近，請後退並保留完整格位。"); return; }
    if (!canvas.current || shots.some(shot => shot.cell === target.cell)) return;
    const next = [...shots, { cell: target.cell, png: canvas.current.toDataURL("image/png") }];
    setShots(next);
    setMessage(next.length === 2 ? "兩格皆已拍攝。依北向和格位對照考古盒。" : "已記錄一格，請尋找第二件線索。");
  };

  useEffect(() => {
    if (!area || !canvas.current) return;
    const surface = canvas.current;
    const context = surface.getContext("2d");
    if (!context) return;
    const ctx: CanvasRenderingContext2D = context;
    const [landscape, bearing, depth, range, evidence] = area;
    const wx = Math.sin(bearing * R) * range;
    const wz = Math.cos(bearing * R) * range;
    const bed = (x: number, z: number) => depth + Math.sin(x * .14 + zone) * 1.25 + Math.cos(z * .11) * .8;
    const rocks = Array.from({ length: 34 }, (_, j) => {
      const angle = j * 2.399 + zone;
      const radius = 12 + j * 2.1;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      return { x, z, size: 1.4 + (j % 5) * .7 };
    }).filter(rock => Math.hypot(rock.x - wx, rock.z - wz) > 15);
    let frame = 0;
    let last = 0;
    let report = 0;
    const key = (event: KeyboardEvent) => {
      if (!surface.parentElement?.contains(document.activeElement)) return;
      if (!["w","a","s","d","q","e","l","p","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key.toLowerCase().length === 1 ? event.key.toLowerCase() : event.key)) return;
      event.preventDefault();
      const k = event.key.toLowerCase();
      if (event.type === "keyup") keys.current.delete(k);
      else if (k === "l" && !event.repeat) toggleLight();
      else if (k === "p" && !event.repeat) photoAction.current();
      else keys.current.add(k);
    };
    const clear = () => { keys.current.clear(); stick.current = {x: 0, y: 0}; };
    const shot = (time: number) => {
      const dt = Math.min(.045, (time - (last || time)) / 1000);
      last = time;
      const p = position.current;
      const pad = navigator.getGamepads?.().find(Boolean);
      const axis = (i: number) => Math.abs(pad?.axes[i] ?? 0) > .18 ? pad!.axes[i] : 0;
      const profile = mapping.current?.id === pad?.id ? mapping.current : null;
      const control = (action: number, fallback: number) => {
        const binding = profile?.bindings[action];
        if (!binding) return fallback;
        const value = ((pad?.axes[binding.index] ?? binding.center) - binding.center) * binding.sign;
        return Math.abs(value) > .18 ? value : 0;
      };
      const pressed = (k: string) => Number(keys.current.has(k));
      const yaw = control(0,axis(0)) + stick.current.x + pressed("d") + pressed("arrowright") - pressed("a") - pressed("arrowleft");
      const thrust = control(1,-axis(1)) - stick.current.y + pressed("w") + pressed("arrowup") - pressed("s") - pressed("arrowdown");
      const dive = control(2,axis(3)) + pressed("e") - pressed("q") + Number(!!pad?.buttons[7]?.pressed) - Number(!!pad?.buttons[6]?.pressed);
      const pitch = Math.max(-.18, Math.min(.38, .17 + (profile ? 0 : axis(2)) * .22));
      p.yaw += Math.max(-1, Math.min(1, yaw)) * dt * 1.35;
      const nx = p.x + Math.sin(p.yaw) * Math.max(-1, Math.min(1, thrust)) * dt * 4.6;
      const nz = p.z + Math.cos(p.yaw) * Math.max(-1, Math.min(1, thrust)) * dt * 4.6;
      const nd = Math.max(0, Math.min(bed(nx, nz) - .8, p.depth + Math.max(-1, Math.min(1, dive)) * dt * 2.8));
      const clearance = Math.min(...rocks.map(rock => Math.max(Math.hypot(nx-rock.x,nz-rock.z)-rock.size,bed(rock.x,rock.z)-nd-rock.size)));
      const hullClearance = Math.max(Math.hypot(nx-wx,nz-wz)-5, bed(wx,wz)-nd-4);
      if (Math.min(clearance,hullClearance) > .65 || nd < p.depth) { p.x = nx; p.z = nz; p.depth = nd; }
      else if (thrust || dive) p.depth = Math.min(p.depth, nd);
      const heading = (Math.round(p.yaw / R) % 360 + 360) % 360;
      const gap = bed(p.x,p.z)-p.depth;
      const warning = gap < 2.7 ? "海床太近，請上浮" : Math.min(clearance,hullClearance) < 2.8 ? "前方有礁石或船體，請減速轉向" : "";
      if (time - report > 100) {
        setHud({depth:p.depth, heading, warning});
        setControllerStatus(pad ? `手把已連線${profile ? "｜已校正" : ""} · 前後 ${Math.round(thrust*100)}% · 升降 ${Math.round(dive*100)}%` : "尚未讀到手把");
        report = time;
      }
      const W = surface.width, H = surface.height;
      const lit = lamp.current;
      const gradient = ctx.createLinearGradient(0,0,0,H);
      gradient.addColorStop(0,p.depth < 1 ? "#65b5c6" : lit ? "#124664" : "#102e46");
      gradient.addColorStop(1,"#020f1b");
      ctx.fillStyle = gradient;
      ctx.fillRect(0,0,W,H);
      const project = (x: number,y: number,z: number) => {
        const dx=x-p.x,dz=z-p.z,dy=y-p.depth;
        const forward=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw);
        const v=forward*Math.cos(pitch)+dy*Math.sin(pitch);
        if(v<.28) return null;
        return {x:W/2+(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))*560/v,y:H/2+(dy*Math.cos(pitch)-forward*Math.sin(pitch))*560/v,v};
      };
      const objects: { v:number; draw:()=>void }[] = [];
      function polygon(points: [number,number,number][], color: string, edge?: string) {
        const vertices=points.map(([x,y,z])=>project(x,y,z));
        if(vertices.some(v=>!v)) return;
        const valid=vertices as NonNullable<ReturnType<typeof project>>[];
        const v=valid.reduce((sum,q)=>sum+q.v,0)/valid.length;
        if(v>(lit?42:23)) return;
        objects.push({v,draw:()=>{
          ctx.globalAlpha=Math.max(.08,1-v/(lit?48:26));
          ctx.beginPath(); valid.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();
          ctx.fillStyle=color;ctx.fill();
          if(edge){ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();}
        }});
      }
      const ground = ["#746f58","#3e555e","#526a63","#586268","#425361","#686657"][zone];
      for(let i=-11;i<=11;i++) for(let j=-11;j<=11;j++){
        const x=(Math.floor(p.x/3)+i)*3,z=(Math.floor(p.z/3)+j)*3;
        polygon([[x,bed(x,z),z],[x+3,bed(x+3,z),z],[x+3,bed(x+3,z+3),z+3],[x,bed(x,z+3),z+3]],ground,(i+j)%3===0?"#40585b":undefined);
      }
      for(const rock of rocks){
        const {x,z,size}=rock,y=bed(x,z);
        polygon([[x-size,y,z],[x+size,y,z],[x+.3,y-size*1.6,z+.4]],"#59666a");
        polygon([[x+size,y,z],[x,y,z+size],[x+.3,y-size*1.6,z+.4]],"#333f49");
      }
      const y=bed(wx,wz), bow=5+zone*.6, beam=1.8+(zone%3)*.45;
      polygon([[wx-bow,y-3,wz],[wx-bow+2,y-.4,wz+beam],[wx+bow-2,y-.4,wz+beam],[wx+bow,y-3,wz],[wx+bow-2,y-3,wz-beam],[wx-bow+2,y-3,wz-beam]],"#715047","#a58464");
      polygon([[wx-bow,y-3,wz],[wx+bow,y-3,wz],[wx+bow-2,y-2.8,wz-beam],[wx-bow+2,y-2.8,wz-beam]],"#433531");
      for(let i=-3;i<=3;i++){
        const x=wx+i*1.15, h=1.3+((i+zone+4)%3)*.6;
        polygon([[x,y-3,wz-.7],[x+.55,y-3,wz-.7],[x+.55,y-3-h,wz-.7],[x,y-3-h,wz-.7]],"#987760");
      }
      let best: { cell:string; distance:number; score:number } | null=null;
      cells.forEach((cell,index)=>{
        const x=wx+5+(index%3)*2,z=wz+4-Math.floor(index/3)*2,d=bed(x+1,z+1)-.07;
        polygon([[x,d,z],[x+2,d,z],[x+2,d,z+2],[x,d,z+2]],"#44666a","#f2cd74");
        const q=project(x+1,d,z+1);
        const clueIndex=evidence.findIndex(n=>n===index);
        const hasEvidence=clueIndex>=0;
        if(!q||q.v>17||!lit)return;
        objects.push({v:q.v-.06,draw:()=>{
          ctx.globalAlpha=Math.max(.25,1-q.v/23);
          if(hasEvidence){ctx.fillStyle="#cb8b60";ctx.beginPath();ctx.ellipse(q.x,q.y,Math.min(34,80/q.v),Math.min(18,40/q.v),-.25,0,Math.PI*2);ctx.fill();}
          ctx.fillStyle="#fff1a9";ctx.font="bold 16px sans-serif";ctx.textAlign="center";ctx.fillText(cell,q.x,q.y+18);
          if(hasEvidence&&q.v<9)ctx.fillText(clues[zone][clueIndex],q.x,q.y-12);
        }});
        const score=Math.hypot(q.x-W/2,q.y-H/2);
        if(hasEvidence&&score<95&&(!best||score<best.score)) best={cell,distance:Math.hypot(x+1-p.x,d-p.depth,z+1-p.z),score};
      });
      aim.current=best;
      const north=project(wx+8,bed(wx+8,wz+7)-.12,wz+7);
      if(north&&north.v<18&&lit) objects.push({v:north.v-.1,draw:()=>{ctx.globalAlpha=1;ctx.fillStyle="#fff4a2";ctx.font="bold 21px sans-serif";ctx.textAlign="center";ctx.fillText("↑ N",north.x,north.y);}});
      for(let j=0;j<16;j++){
        const t=time*.001+j, x=Math.sin(t*.43+j)*31+wx*.5,z=Math.cos(t*.31+j)*30+wz*.5;
        const q=project(x,depth-3-j%7,z);
        if(!q||q.v>20)continue;
        objects.push({v:q.v,draw:()=>{
          const size=Math.min(25,50/q.v);
          ctx.globalAlpha=.45;ctx.fillStyle="#83b6b9";
          ctx.beginPath();ctx.ellipse(q.x,q.y,size,size*.32,0,0,Math.PI*2);ctx.fill();
          ctx.beginPath();ctx.moveTo(q.x-size*.6,q.y);ctx.lineTo(q.x-size*1.5,q.y-size*.48);ctx.lineTo(q.x-size*1.5,q.y+size*.48);ctx.fill();
        }});
      }
      objects.sort((a,b)=>b.v-a.v).forEach(o=>o.draw());
      ctx.globalAlpha=1;
      const vignette=ctx.createRadialGradient(W/2,H/2,55,W/2,H/2,W*.56);
      vignette.addColorStop(0,"transparent");vignette.addColorStop(1,lit?"#020b17b0":"#010816ee");
      ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
      ctx.fillStyle="#c7edef";ctx.font="16px monospace";ctx.textAlign="left";
      ctx.fillText(landscape+"  "+p.depth.toFixed(1)+" m  "+String(heading).padStart(3,"0")+"°",20,28);
      ctx.textAlign="center";ctx.fillText("＋",W/2,H/2+6);
      if(best){const target=best as {cell:string;distance:number};ctx.fillText(target.cell+" · "+target.distance.toFixed(1)+" m",W/2,H/2+37);}
      const actions={photo:!!pad?.buttons[0]?.pressed,light:!!pad?.buttons[1]?.pressed};
      if(actions.photo&&!gamepadActions.current.photo)photoAction.current();
      if(actions.light&&!gamepadActions.current.light)toggleLight();
      gamepadActions.current=actions;
      frame=requestAnimationFrame(shot);
    };
    window.addEventListener("keydown",key);
    window.addEventListener("keyup",key);
    window.addEventListener("blur",clear);
    frame=requestAnimationFrame(shot);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown",key);
      window.removeEventListener("keyup",key);
      window.removeEventListener("blur",clear);
      clear();
    };
  }, [area,zone]);

  return <section className="rov-simulator">
    <h2>船上 ROV 操控台</h2>
    {!area ? <>
      <p>選擇探索區域。每次從水面出發，先看方位與深度提示，再下潛搜尋。</p>
      <div className="rov-zones">{zones.map(([name],i)=><button type="button" key={name} onClick={()=>launch(i)}>區域 {i+1}｜{name}</button>)}</div>
    </> : <>
      <div className="rov-monitor" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)){keys.current.clear();}}}>
        <canvas ref={canvas} width={960} height={520} tabIndex={0} aria-label="ROV 即時視野。方向鍵航行，E 下潛，Q 上浮，L 開關燈，P 拍照。" />
        <div className="rov-hud"><b>水深 {hud.depth.toFixed(1)} m</b><b>方位 {String(hud.heading).padStart(3,"0")}° {["北","東北","東","東南","南","西南","西","西北"][Math.round(hud.heading/45)%8]}</b></div>
        {hud.warning&&<strong className="rov-warning" role="alert">{hud.warning}</strong>}
        <div className="rov-controls">
          <button type="button" className="rov-stick" onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);}} onPointerMove={event=>{
            if(!event.currentTarget.hasPointerCapture(event.pointerId))return;
            const rect=event.currentTarget.getBoundingClientRect();
            stick.current={x:Math.max(-1,Math.min(1,2*(event.clientX-rect.left)/rect.width-1)),y:Math.max(-1,Math.min(1,2*(event.clientY-rect.top)/rect.height-1))};
            event.currentTarget.style.setProperty("--stick-x",stick.current.x*23+"px");
            event.currentTarget.style.setProperty("--stick-y",stick.current.y*23+"px");
          }} onLostPointerCapture={event=>{stick.current={x:0,y:0};event.currentTarget.style.removeProperty("--stick-x");event.currentTarget.style.removeProperty("--stick-y");}}>航行搖桿</button>
          {([["上浮","q"],["下潛","e"]] as const).map(([label,key])=><button type="button" key={key} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(key);}} onLostPointerCapture={()=>keys.current.delete(key)} onKeyDown={e=>{if(e.key===" "||e.key==="Enter")keys.current.add(key);}} onKeyUp={()=>keys.current.delete(key)}>{label}</button>)}
          <button type="button" aria-pressed={light} onClick={toggleLight}>探照燈 {light?"開":"關"}</button>
          <button type="button" onClick={()=>photoAction.current()}>拍照</button>
        </div>
      </div>
      <p>{controllerStatus}</p>
      <button type="button" onClick={calibrate}>{calibration ? "記錄這個方向" : "手把校正"}</button>
      {calibration ? <p role="status">請把「{calibrationSteps[calibration.bindings.length]}」推到底並保持，再用滑鼠點上方按鈕。</p> : <p>開始校正前，先放開兩支搖桿和扳機。</p>}
      <p>拖曳搖桿前後航行、左右旋轉一整圈。鍵盤方向鍵或 WASD，Q 上浮、E 下潛。標準實體手把左搖桿航行與轉向，右搖桿往下下潛、往上上浮，A 拍照、B 開關燈。</p>
      <p>提示：{hint===0?`沿 ${Math.round(area[1]/45)*45}° 附近扇形搜尋，先下潛至約 ${area[2]-5} m。`:hint===1?`以投放點為起點，搜索 ${area[1]}° 附近、離投放點約 ${Math.round(area[3]/10)*10} m 的海床。`:"找到船體後，沿外側搜尋金色探方，開燈觀察。將有文物的格子置於準星中央，保持適當距離拍照。"}</p>
      <button type="button" onClick={()=>setHint(Math.min(2,hint+1))}>下一個提示</button>{" "}
      <button type="button" onClick={()=>{if(window.confirm("返回區域選擇？本次尚未下載的照片會清除。"))setZone(-1);}}>返回區域選擇</button>
      <p role="status">{message || "從水面下潛，搜尋沉船與兩格文物線索。"}</p>
      <p>探方方位：北在上，左西右東。北排 A1・A2・A3，南排 B1・B2・B3。</p>
      <div className="rov-zones">{shots.map(s=><a key={s.cell} href={s.png} download={`ROV-區域${zone+1}-${s.cell}.png`}><img src={s.png} alt={s.cell+" 探方拍攝紀錄"} />下載 {s.cell} 照片</a>)}</div>
      {shots.length===2&&onComplete&&<button type="button" className="primary" onClick={()=>onComplete(String(zone+1))}>確認兩張證據，回到船名檢核</button>}
    </>}
  </section>;
}
