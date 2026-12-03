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
const voyageScale = 3.25;
const cells = ["A1", "A2", "A3", "B1", "B2", "B3"];
const clues = [
  ["船板", "銅水龍頭"], ["舷窗框", "青花瓷碗"], ["玻璃杯", "磚瓦"],
  ["砲彈", "弧形銅片"], ["龍紋銅罐", "門字形船件"], ["青花碗", "乾隆通寶"],
] as const;
type Position = { x: number; z: number; depth: number; yaw: number };
type Shot = { cell: string; png: string };
type RecordedPhoto = Shot & { zone: number };

function readRovPhotos(key: string): RecordedPhoto[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function RovPhotoRecord({ recordKey }: { recordKey?: string }) {
  const [photos, setPhotos] = useState<RecordedPhoto[]>([]);
  useEffect(() => { setPhotos(recordKey ? readRovPhotos(recordKey) : []); }, [recordKey]);
  return <section>
    <h3>小組 ROV 照片</h3>
    <p>照片保存在本裝置。依海域與探方格位對照考古盒。</p>
    {photos.length ? <div className="rov-zones">{photos.map(photo =>
      <figure key={photo.zone + photo.cell} style={{margin:0}}>
        <a href={photo.png} download={`ROV-區域${photo.zone}-${photo.cell}.jpg`}>
          <img src={photo.png} alt={`區域 ${photo.zone}，${photo.cell}`} />
        </a>
        <figcaption>區域 {photo.zone} · {photo.cell}</figcaption>
      </figure>
    )}</div> : <p>這個小組尚未在本裝置拍照。</p>}
  </section>;
}
type AxisBinding = { index: number; center: number; sign: number };
const calibrationSteps = ["左搖桿往右", "左搖桿往前"];

export default function RovSimulator({ onComplete, recordKey }: { onComplete?: (zone: string) => void; recordKey?: string }) {
  const [zone, setZone] = useState(-1);
  const [light, setLight] = useState(false);
  const [hud, setHud] = useState({ depth: 0, heading: 0, warning: "", pitch: 0, altitude: 0, hover: true, x: 0, z: 0 });
  const [hint, setHint] = useState(0);
  const [message, setMessage] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [latestPhoto, setLatestPhoto] = useState("");
  const [calibration, setCalibration] = useState<{ center: number[]; bindings: AxisBinding[]; id: string } | null>(null);
  const [controllerStatus, setControllerStatus] = useState("尚未讀到手把");
  const mapping = useRef<{ id: string; bindings: AxisBinding[] } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const position = useRef<Position>({ x: 0, z: 0, depth: 0, yaw: 0 });
  const aim = useRef<{ cell: string; distance: number } | null>(null);
  const calibrationActive = useRef(false);
  const lamp = useRef(false);
  const gamepadActions = useRef({ photo: false, light: false });
  const photoAction = useRef<() => void>(() => {});
  const area = zones[zone];
  calibrationActive.current = calibration !== null;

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
    lamp.current = false;
    aim.current = null;
    setLight(false);
    setHint(0);
    setShots([]);
    setLatestPhoto("");
    setMessage("");
    setZone(index);
  }

  function toggleLight() {
    lamp.current = !lamp.current;
    setLight(lamp.current);
  }

  photoAction.current = () => {
    if (!canvas.current) return;
    const png = canvas.current.toDataURL("image/png");
    setLatestPhoto(png);
    const save = (cell: string) => {
      if (!recordKey) return;
      try {
        const prior = readRovPhotos(recordKey);
        const entry = { cell, zone: zone + 1, png: canvas.current!.toDataURL("image/jpeg", .72) };
        localStorage.setItem(recordKey, JSON.stringify([entry, ...prior.filter(p => p.cell !== cell || p.zone !== entry.zone)].slice(0, 8)));
      } catch {
        return false;
      }
      return true;
    };
    const saved = save("航拍");
    if (!lamp.current) { setMessage("已拍照。請打開探照燈，再拍攝探方證據。"); return; }
    const target = aim.current;
    if (!target || target.distance > 9) { setMessage("已拍照。探方太遠或未對準，請慢速靠近，把有文物的格子移到準星中央。"); return; }
    if (target.distance < 2) { setMessage("已拍照。距離太近，請後退並保留完整格位。"); return; }
    if (shots.some(shot => shot.cell === target.cell)) { setMessage("已拍照。這一格已記錄，請尋找另一格文物。"); return; }
    const next = [...shots, { cell: target.cell, png }];
    setShots(next);
    const evidenceSaved = save(target.cell);
    setMessage(saved === false || evidenceSaved === false ? "已拍照，但裝置無法儲存，請下載照片。" : next.length === 2 ? "兩格皆已拍攝。依北向和格位對照考古盒。" : "已記錄一格，請尋找第二件線索。");
  };

  useEffect(() => {
    if (!area || !canvas.current) return;
    const surface = canvas.current;
    const context = surface.getContext("2d");
    if (!context) return;
    const ctx: CanvasRenderingContext2D = context;
    const scenery = new Image();
    scenery.src = `/rov-scenery/${zone % 5 + 1}.png`;
    const [landscape, bearing, depth, originalRange, evidence] = area;
    const range = originalRange * voyageScale;
    const wx = Math.sin(bearing * R) * range;
    const wz = Math.cos(bearing * R) * range;
    const bed = (x: number, z: number) => 32.2 + (depth-24)*.035 + Math.sin(x * .14 + zone) * .65 + Math.cos(z * .11) * .35;
    let frame = 0;
    let last = 0;
    let report = 0;
    let impactUntil = 0;
    let fishImpact = false;
    let contact = false;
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
      const driving = !!pad && !calibrationActive.current && !document.hidden && document.hasFocus();
      const yaw = driving ? control(0, axis(0)) : 0;
      const thrust = driving ? control(1, -axis(1)) : 0;
      const trigger = (index:number) => {
        const value = pad?.buttons[index]?.value ?? 0;
        return value > .15 ? value : 0;
      };
      const dive = driving ? trigger(6) - trigger(7) : 0;
      const pitch = Math.max(-.18, Math.min(.38, .17 + (driving && !profile ? axis(2) : 0) * .22));
      const hover = !yaw && !thrust && !dive;
      p.yaw += Math.max(-1, Math.min(1, yaw)) * dt * 1.35;
      const nx = p.x + Math.sin(p.yaw) * Math.max(-1, Math.min(1, thrust)) * dt * 4.6;
      const nz = p.z + Math.cos(p.yaw) * Math.max(-1, Math.min(1, thrust)) * dt * 4.6;
      const nd = Math.max(0, p.depth + Math.max(-1, Math.min(1, dive)) * dt * 2.8);
      const obstacles = (x: number, z: number, d: number) => Math.min(
        Math.max(Math.hypot(x-wx,z-wz)-5, bed(wx,wz)-d-4),
      );
      const clearance = obstacles(p.x,p.z,p.depth);
      const nextClearance = obstacles(nx,nz,nd);
      const floorContact = nd > bed(nx,nz)-.8 && (dive > 0 || !!thrust);
      const objectContact = nextClearance < .65 && nextClearance < clearance && (!!thrust || dive > 0);
      const fish = Array.from({ length: 22 }, (_, j) => {
        const t = time * .001 + j * .19;
        return { x: wx*.65 + Math.sin(t*.31+j*.8)*24, z: wz*.65 + Math.cos(t*.29+j*.8)*24, y: 24 + Math.sin(t+j)*3 + j%5 };
      });
      const fishContact = fish.some(f => Math.hypot(f.x-nx, f.z-nz, f.y-nd) < 1.05);
      const hit = floorContact || objectContact || fishContact;
      if (hit && !contact) {
        impactUntil = time + 850;
        fishImpact = fishContact;
        void pad?.vibrationActuator?.playEffect("dual-rumble", {
          duration: 210, startDelay: 0, strongMagnitude: .85, weakMagnitude: .65,
        }).catch(() => {});
      }
      contact = hit;
      if (!hit) { p.x = nx; p.z = nz; p.depth = nd; }
      else if (dive < 0) p.depth = nd;
      const heading = (Math.round(p.yaw / R) % 360 + 360) % 360;
      const gap = bed(p.x,p.z)-p.depth;
      const warning = time < impactUntil ? fishImpact ? "碰到魚群！停止推進，等魚游開" : "碰撞！停止推進，後退或上浮" : gap < 2.7 ? "海床太近，請上浮" : clearance < 2.8 ? "靠近礁石或船體，請減速" : "";
      if (time - report > 100) {
        setHud({depth:p.depth, heading, warning, pitch:Math.round(pitch/R), altitude:gap, hover, x:p.x, z:p.z});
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
      const wreckDistance = Math.hypot(p.x-wx,p.z-wz);
      const siteBlend = Math.max(0, Math.min(1, (24-wreckDistance)/14)) *
        Math.max(0, Math.min(1, (p.depth-20)/8));
      if (siteBlend && scenery.complete && scenery.naturalWidth) {
        const iw = scenery.naturalWidth, ih = scenery.naturalHeight;
        const relative = Math.atan2(Math.sin(p.yaw-bearing*R), Math.cos(p.yaw-bearing*R));
        const center = ((.64 + relative/(2*Math.PI))%1+1)%1;
        const span = .23 + Math.min(wreckDistance,24)*.005;
        const start = ((center-span/2+1)%1)*iw;
        const first = Math.min(iw-start,span*iw);
        const width = W*first/(span*iw);
        const near = Math.max(0,Math.min(1,(36-Math.hypot(p.x-wx,p.z-wz))/16));
        const submerged = Math.max(0,Math.min(1,p.depth/25));
        const cropY = ih*(.04+submerged*.16);
        const cropHeight = ih*(.34+submerged*.45);
        ctx.globalAlpha = siteBlend*submerged*(.55 + .45*near)*(lit ? 1 : .77);
        ctx.drawImage(scenery,start,cropY,first,cropHeight,0,0,width,H);
        if(width<W-.01) ctx.drawImage(scenery,0,cropY,span*iw-first,cropHeight,width,0,W-width,H);
        ctx.globalAlpha = 1;
      }
      const project = (x: number,y: number,z: number) => {
        const dx=x-p.x,dz=z-p.z,dy=y-p.depth;
        const forward=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw);
        const v=forward*Math.cos(pitch)+dy*Math.sin(pitch);
        if(v<.28) return null;
        return {x:W/2+(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))*560/v,y:H/2+(dy*Math.cos(pitch)-forward*Math.sin(pitch))*560/v,v};
      };
      const objects: { v:number; draw:()=>void }[] = [];
      // World-space landmarks keep their coordinates as the camera moves.
      const hash = (x:number,z:number) => {
        const value=Math.sin(x*127.1+z*311.7+zone*23.7)*43758.5453;
        return value-Math.floor(value);
      };
      const tile = 6;
      for(let dx=-10;dx<=10;dx++) for(let dz=-10;dz<=10;dz++) {
        const gx=Math.floor(p.x/tile)+dx, gz=Math.floor(p.z/tile)+dz;
        const x=(gx+hash(gx,gz))*tile, z=(gz+hash(gz,gx))*tile;
        if(Math.hypot(x-wx,z-wz)<15) continue;
        const size=.45+hash(gx+6,gz)*2.15;
        const q=project(x,bed(x,z)-size*.42,z);
        if(!q||q.v<.8||q.v>55||q.x<-W*.5||q.x>W*1.5)continue;
        const radius=Math.min(310,size*560/q.v);
        objects.push({v:q.v,draw:()=>{
          ctx.globalAlpha=(1-siteBlend)*Math.min(1,q.v/2)*Math.exp(-q.v/(lit?28:16));
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(q.x,q.y,radius,radius*.46,-.12,0,Math.PI*2);
          ctx.clip();
          if(scenery.complete&&scenery.naturalWidth){
            const iw=scenery.naturalWidth, ih=scenery.naturalHeight;
            ctx.drawImage(scenery,iw*(.03+hash(gx,gz)*.22),ih*.66,iw*.13,ih*.20,q.x-radius,q.y-radius*.5,radius*2,radius);
          } else {
            ctx.fillStyle="#39545a";ctx.fillRect(q.x-radius,q.y-radius*.5,radius*2,radius);
          }
          ctx.restore();
        }});
      }
      const sandStep=2;
      for(let dx=-17;dx<=17;dx++)for(let dz=-17;dz<=17;dz++){
        const gx=Math.floor(p.x/sandStep)+dx,gz=Math.floor(p.z/sandStep)+dz;
        const x=(gx+hash(gx,gz))*sandStep,z=(gz+hash(gz,gx))*sandStep;
        const q=project(x,bed(x,z),z);
        if(!q||q.v<.9||q.v>34||q.x<0||q.x>W||q.y<0||q.y>H)continue;
        objects.push({v:q.v,draw:()=>{
          ctx.globalAlpha=(1-siteBlend)*(lit?.65:.39)*Math.exp(-q.v/22);
          ctx.fillStyle=hash(gx-3,gz)>.55?"#a4aaa0":"#537c7c";
          const pebble=Math.min(20,(1+hash(gz+1,gx)*14)/q.v);
          ctx.beginPath();ctx.ellipse(q.x,q.y,pebble,pebble*.45,0,0,Math.PI*2);ctx.fill();
        }});
      }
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
      let best: { cell:string; distance:number; score:number } | null=null;
      cells.forEach((cell,index)=>{
        const x=wx+5+(index%3)*2,z=wz+4-Math.floor(index/3)*2,d=bed(x+1,z+1)-.07;
        if (lit) polygon([[x,d,z],[x+2,d,z],[x+2,d,z+2],[x,d,z+2]],"transparent","#f2cd74");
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
      for(const f of fish){
        const q=project(f.x,f.y,f.z);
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
      for(let j=0;j<64;j++){
        const x=(j*149.23+Math.sin(time*.0002+j)*36+W)%W;
        const y=(j*73.31+time*.009)%H;
        ctx.globalAlpha=(lit?.19:.08)*(1-Math.abs(x-W/2)/W);
        ctx.fillStyle="#d1f5ed";ctx.fillRect(x,y,j%7===0?2:1,1);
      }
      ctx.globalAlpha=1;
      const vignette=ctx.createRadialGradient(W/2,H/2,55,W/2,H/2,W*.56);
      vignette.addColorStop(0,"transparent");vignette.addColorStop(1,lit?"#020b17b0":"#010816ee");
      ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
      ctx.fillStyle="#c7edef";ctx.font="16px monospace";ctx.textAlign="left";
      ctx.fillText(landscape+"  "+p.depth.toFixed(1)+" m  "+String(heading).padStart(3,"0")+"°",20,28);
      ctx.textAlign="center";ctx.fillText("＋",W/2,H/2+6);
      if(best){const target=best as {cell:string;distance:number};ctx.fillText(target.cell+" · "+target.distance.toFixed(1)+" m",W/2,H/2+37);}
      const actions={photo:!!pad?.buttons[0]?.pressed,light:!!pad?.buttons[1]?.pressed};
      if(driving&&actions.photo&&!gamepadActions.current.photo)photoAction.current();
      if(driving&&actions.light&&!gamepadActions.current.light)toggleLight();
      gamepadActions.current=actions;
      frame=requestAnimationFrame(shot);
    };
    frame=requestAnimationFrame(shot);
    return ()=>{
      cancelAnimationFrame(frame);
    };
  }, [area,zone]);

  return <section className="rov-simulator">
    <h2>船上 ROV 操控台</h2>
    {!area ? <>
      <p>選擇探索區域。每次從水面出發，先看方位與深度提示，再下潛搜尋。</p>
      <div className="rov-zones">{zones.map(([name],i)=><button type="button" key={name} onClick={()=>launch(i)}>區域 {i+1}｜{name}</button>)}</div>
    </> : <>
      <div className={`rov-monitor rov-console ${hud.warning.startsWith("碰撞") ? "rov-impact" : ""}`}>
        <div className="rov-camera">
          <canvas ref={canvas} width={960} height={520} aria-label="ROV 即時水下影像" />
          <span className="rov-camera-label">水下影像 · CAM 01</span>
          {hud.warning && <strong className="rov-warning" role="alert">{hud.warning}</strong>}
        </div>
        <aside className="rov-instruments" aria-label="航行儀表">
          <RovNavigation x={hud.x} z={hud.z} heading={hud.heading} bearing={area[1]} distance={area[3]*voyageScale} hint={hint} />
          <dl><div><dt>水深</dt><dd>{hud.depth.toFixed(1)} m</dd></div><div><dt>距海床</dt><dd>{hud.altitude.toFixed(1)} m</dd></div></dl>
          <div className="rov-compass" aria-label={`方位 ${hud.heading} 度`}>
            <div className="rov-compass-ring" style={{ transform: `rotate(${-hud.heading}deg)` }}>
              <span>北</span><span>東</span><span>南</span><span>西</span>
            </div>
            <output>{String(hud.heading).padStart(3,"0")}°</output>
          </div>
          <strong>{hud.hover ? "懸停" : "航行中"}</strong>
          <small>探照燈 {light ? "開" : "關"} · 照片 {shots.length}／2</small>
        </aside>
      </div>
      <p>{controllerStatus}</p>
      <button type="button" onClick={calibrate}>{calibration ? "記錄這個方向" : "手把校正"}</button>
      {calibration ? <p role="status">請把「{calibrationSteps[calibration.bindings.length]}」推到底並保持，再用滑鼠點上方按鈕。</p> : <p>開始校正前，先放開兩支搖桿和扳機。</p>}
      <p>左搖桿航行與轉向，LT 下潛、RT 上浮。放開左搖桿和扳機即可定點懸停。A 拍照，B 開關燈。</p>
      <p>提示：{hint===0?`沿 ${Math.round(area[1]/45)*45}° 附近扇形搜尋，先下潛至約 25 m。`:hint===1?`以投放點為起點，搜索 ${area[1]}° 附近、離投放點約 ${Math.round(area[3]*voyageScale/10)*10} m 的海床。`:"找到船體後，沿外側搜尋金色探方。開燈並將有文物的格子置於準星中央，保持適當距離拍照。"}</p>
      <button type="button" onClick={()=>setHint(Math.min(2,hint+1))}>下一個提示</button>{" "}
      <button type="button" onClick={()=>{if(window.confirm("返回區域選擇？本次尚未下載的照片會清除。"))setZone(-1);}}>返回區域選擇</button>
      <p role="status">{message || "從水面下潛，搜尋沉船與兩格文物線索。"}</p>
      <p>探方方位：北在上，左西右東。北排 A1・A2・A3，南排 B1・B2・B3。</p>
      {latestPhoto && <figure className="rov-photo-preview"><img src={latestPhoto} alt="最近一次拍下的 ROV 水下影像" /><figcaption>最近一次拍照</figcaption><a href={latestPhoto} download="ROV-水下照片.png">下載這張照片</a></figure>}
      <div className="rov-zones">{shots.map(s=><a key={s.cell} href={s.png} download={`ROV-區域${zone+1}-${s.cell}.png`}><img src={s.png} alt={s.cell+" 探方拍攝紀錄"} />下載 {s.cell} 照片</a>)}</div>
      {shots.length===2&&onComplete&&<button type="button" className="primary" onClick={()=>onComplete(String(zone+1))}>確認兩張證據，回到船名檢核</button>}
    </>}
  </section>;
}

function RovNavigation({ x,z,heading,bearing,distance,hint }: {
  x:number; z:number; heading:number; bearing:number; distance:number; hint:number;
}) {
  const scale=85/Math.max(distance+18,Math.hypot(x,z)+12);
  const px=110+x*scale, py=110-z*scale;
  const search=hint===0?Math.round(bearing/45)*45:bearing;
  const theta=search*R;
  const inner=hint===0?12:Math.max(10,distance-15);
  const outer=distance+13;
  const width=(hint===0?24:13)*R;
  const corner=(r:number,a:number)=>`${110+r*scale*Math.sin(a)},${110-r*scale*Math.cos(a)}`;
  const sector=[corner(inner,theta-width),corner(outer,theta-width),corner(outer,theta+width),corner(inner,theta+width)].join(" ");
  return <figure className="rov-map-nav">
    <svg viewBox="0 0 220 220" role="img" aria-label="北向在上，顯示投放點、ROV 位置與搜索範圍">
      <circle cx="110" cy="110" r="94" fill="#092233" stroke="#6a9cab" />
      {[20,40,60].map(m=><circle key={m} cx="110" cy="110" r={m*scale} fill="none" stroke="#446571" strokeDasharray="3 4" />)}
      <path d="M110 19V201M19 110H201" stroke="#446571" />
      <text x="110" y="15" textAnchor="middle" fill="#ddf6ff" fontSize="13">北 N</text>
      <polygon points={sector} fill="#ffdc5240" stroke="#ffdc52" strokeDasharray="4 3" />
      <circle cx="110" cy="110" r="4" fill="white" />
      <line x1="110" y1="110" x2={px} y2={py} stroke="#98dcef" strokeDasharray="3 4" />
      <path d="M0 -9 L6 6 L0 3 L-6 6 Z" transform={`translate(${px},${py}) rotate(${heading})`} fill="#89e6f7" stroke="#081721" />
    </svg>
    <figcaption><strong>距沉船約 {Math.hypot(x-distance*Math.sin(bearing*R),z-distance*Math.cos(bearing*R)).toFixed(0)} m</strong><br />水平距離 · 白點是投放點，藍箭頭是 ROV，黃色是搜尋區。</figcaption>
  </figure>;
}
