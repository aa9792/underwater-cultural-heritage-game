"use client";

import { createRovWorld } from "../components/rov3d/RovWorld";
import { SonarPanel, type SonarScan } from "../components/rov3d/SonarPanel";
import { AudioManager, defaultMix, readMix } from "../lib/rov3d/AudioManager";
import type { SonarRange } from "../lib/rov3d/sonar";
import { regions } from "../lib/rov3d/regions";
import { trailFor, wreckLayout } from "../lib/rov3d/exploration";
import { createSchool } from "../lib/rov3d/fishSchool";
import { evidencePhotos, hullPhotoCell, isEvidenceDistance, surveys } from "../lib/rov3d/survey";
import RovControllerGuide from "./RovControllerGuide";
import type { RovEvidence } from "../lib/rov3d/handoff";

import { useEffect, useRef, useState } from "react";

const R = Math.PI / 180;
const surfaceStart = { x: 0, z: 0, depth: 0, yaw: 280 * R };
const surfaceHud = { depth: surfaceStart.depth, heading: 280, warning: "", pitch: 0, altitude: 0, hover: true, x: 0, z: 0 };
// Positions on the 748 × 736 inset map. These indicate teaching areas, not wreck coordinates.
const areaPins = [
  [178,484], // 1 澎湖姑婆嶼，澎湖北側
  [243,505], // 2 查母嶼南方，澎湖東側
  [522,530], // 3 綠島外海
  [231,548], // 4 將軍嶼東南方
  [224,213], // 5 東引，馬祖圖框北側
  [170,543], // 6 將軍澳
] as const;
const cells = ["A1", "A2", "A3", "B1", "B2", "B3"];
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

export default function RovSimulator({ onComplete, recordKey, recipient, sending, delivered, deliveryStatus, assignedZone }: { onComplete?: (evidence: RovEvidence) => void; recordKey?: string; recipient?: string; sending?: boolean; delivered?: boolean; deliveryStatus?: string; assignedZone?: number }) {
  const [zone, setZone] = useState(onComplete ? -1 : 0);
  const [audioRunning,setAudioRunning]=useState(false);
  const [mix,setMix]=useState(defaultMix);
  const [mode,setMode]=useState<"camera"|"sonar">("camera");
  const [range,setRange]=useState<SonarRange>(50);
  const [scan,setScan]=useState<SonarScan|null>(null);
  const [bindings,setBindings]=useState({mode:2,ping:3});
  const audio=useRef<AudioManager|null>(null);
  const worldRef=useRef<ReturnType<typeof createRovWorld>|null>(null);
  const lastPing=useRef(-10000);
  const previousSonarButtons=useRef({mode:false,ping:false});
  const pingAction=useRef<()=>void>(()=>{});
  const sonarBindings=useRef(bindings);
  sonarBindings.current=bindings;
  useEffect(()=>{
    setMix(readMix());
    startAudio();
    return ()=>{audio.current?.dispose();audio.current=null;};
  },[]);
  function startAudio(){
    try{
      const manager=audio.current??(audio.current=new AudioManager(readMix()));
      manager.onStateChange=()=>{if(audio.current===manager)setAudioRunning(manager.running);};
      if(manager.running){setAudioRunning(true);return;}
      void manager.resume().then(()=>{if(audio.current===manager)setAudioRunning(manager.running);}).catch(()=>{});
    }catch{/* Play remains available without audio. */}
  }
  function updateMix(next:typeof defaultMix){
    setMix(next);
    try{localStorage.setItem("rov-audio-v2",JSON.stringify(next));}catch{/* Session settings still apply. */}
    startAudio();
    audio.current?.apply(next);
  }
  pingAction.current=()=>{
    if(!worldRef.current)return;
    const now=performance.now();
    if(now-lastPing.current<600)return;
    lastPing.current=now;
    const p=position.current;
    audio.current?.event("ping");
    const echoes=worldRef.current.ping(p,range);
    const contacts=[...echoes].sort((a,b)=>a.distance-b.distance);
    for(let i=0,prior=-20;i<contacts.length;i++){
      const contact=contacts[i];
      if(contact.distance-prior<12)continue;
      audio.current?.event("echo",.10+contact.distance*.006,contact.strength);
      prior=contact.distance;
    }
    setScan({echoes,range,heading:(Math.round(p.yaw*180/Math.PI)%360+360)%360,x:p.x,z:p.z,sequence:now});
  };
  const [light, setLight] = useState(false);
  const [hud, setHud] = useState(surfaceHud);
  const [cameraError,setCameraError]=useState("");
  const [targetText,setTargetText]=useState("");
  const [hint, setHint] = useState(0);
  const [seed,setSeed]=useState(104);
  const [clueCount,setClueCount]=useState(4);
  const [difficulty,setDifficulty]=useState("normal");
  const [fullMap,setFullMap]=useState(false);
  const [discovery,setDiscovery]=useState(0);
  const [explored,setExplored]=useState<string[]>([]);
  const surveyed=useRef(new Set<string>());
  const discover=useRef<()=>string>(()=>"");
  const discovered=useRef(0);
  const mission=surveys[zone]??surveys[0];
  const region=regions[mission.profile];
  const mapSeed=seed+mission.seed-104;
  const layout=wreckLayout(mapSeed);
  const trail=trailFor(mapSeed,clueCount);
  const [message, setMessage] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const shotRef = useRef<Shot[]>([]);
  const [latestPhoto, setLatestPhoto] = useState("");
  const [calibration, setCalibration] = useState<{ center: number[]; bindings: AxisBinding[]; id: string } | null>(null);
  const [controllerStatus, setControllerStatus] = useState("尚未讀到手把");
  const mapping = useRef<{ id: string; bindings: AxisBinding[] } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const simulator = useRef<HTMLElement>(null);
  const position = useRef<Position>({...surfaceStart});
  const aim = useRef<{ cell: string; distance: number; clue?: string } | null>(null);
  const calibrationActive = useRef(false);
  const lamp = useRef(false);
  const gamepadActions = useRef({ photo: false, light: false });
  const photoAction = useRef<() => void>(() => {});
  const area = surveys[zone];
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
    if(assignedZone !== undefined && assignedZone !== index+1)return;
    startAudio();
    setMode("camera");setScan(null);lastPing.current=-10000;
    surveyed.current.clear();
    discovered.current=0;
    setDiscovery(0);
    setExplored([]);
    setCameraError("");
    setTargetText("");
    position.current = {...surfaceStart};
    setHud(surfaceHud);
    lamp.current = false;
    aim.current = null;
    setLight(false);
    setHint(0);
    shotRef.current = recordKey ? evidencePhotos(index, readRovPhotos(recordKey)) : [];
    setShots(shotRef.current);
    setLatestPhoto("");
    setMessage("");
    setZone(index);
    requestAnimationFrame(()=>simulator.current?.scrollIntoView({ block:"start" }));
  }

  function toggleLight() {
    lamp.current = !lamp.current;
    setLight(lamp.current);
  }

  photoAction.current = () => {
    if (!canvas.current) return;
    audio.current?.event("photo");
    const source=canvas.current;
    const photo=document.createElement("canvas");
    photo.width=source.width;
    photo.height=source.height;
    const ink=photo.getContext("2d");
    if(!ink)return;
    ink.drawImage(source,0,0);
    ink.fillStyle="#092130";
    ink.fillRect(0,photo.height-38,photo.width,38);
    const pose=position.current;
    const heading=(Math.round(pose.yaw/R)%360+360)%360;
    const target=aim.current;
    const evidenceLabel=target&&isEvidenceDistance(target.distance)
      ? target.cell === hullPhotoCell ? " · 船身舊字" : ` · 探方 ${target.cell} · ${target.clue ?? ""} · 北排 A / 南排 B` : "";
    ink.font="16px sans-serif";
    ink.fillStyle="#e4f8fa";
    ink.fillText(`區域 ${zone+1} · 深度 ${pose.depth.toFixed(1)} m · 航向 ${heading}°${evidenceLabel}`,14,photo.height-13);
    const png = photo.toDataURL("image/jpeg", .68);
    setLatestPhoto(png);
    const save = (cell: string) => {
      if (!recordKey) return;
      try {
        const prior = readRovPhotos(recordKey);
        const entry = { cell, zone: zone + 1, png: photo.toDataURL("image/jpeg", .72) };
        localStorage.setItem(recordKey, JSON.stringify([entry, ...prior.filter(p => p.cell !== cell || p.zone !== entry.zone)].slice(0, 8)));
      } catch {
        return false;
      }
      return true;
    };
    if (lamp.current && target && isEvidenceDistance(target.distance)) {
      const isHull = target.cell === hullPhotoCell;
      if (shotRef.current.some(shot => shot.cell === target.cell)) {
        setMessage(shotRef.current.length === 3 ? "三張證據已保留。" : isHull ? "船名照片已保留，請到探方找還沒拍的文物格。" : "這格文物已保留，請拍另一格；船名也要拍一張。");
        return;
      }
      const next = [...shotRef.current, { cell: target.cell, png }];
      shotRef.current = next;
      setShots(next);
      const evidenceSaved = save(target.cell);
      setMessage((next.length === 3 ? onComplete ? `三張證據已拍齊，可送出給${recipient}。` : "三張證據已拍齊；示範模式不送出照片。" : isHull ? "已保留船名照片，請確認兩格文物都已拍攝。" : "已保留這格文物照片；請確認另一格與船名也有照片。") +
        (evidenceSaved === false ? " 此裝置無法儲存，請先下載照片。" : ""));
      return;
    }
    save("航拍");
    if (!lamp.current) { setMessage("已拍一般照片。請開燈，再將準星對準探方文物。"); return; }
    const discoveryMessage=discover.current();
    if(discoveryMessage) { audio.current?.event("discovery");setMessage(discoveryMessage); return; }
    if (target && target.distance < 1.5) { setMessage("已拍一般照片。距離太近，請稍微後退。"); return; }
    setMessage("已拍一般照片，不計入證據。請開燈，靠近船身舊字，或對準船尾探方內有文物的一格。");
  };

  useEffect(() => {
    if (!area || !canvas.current) return;
    const surface = canvas.current;
    const evidence = area.evidence;
    let world: ReturnType<typeof createRovWorld>;
    try {
      world = createRovWorld(surface,mapSeed,evidence,area.clues,undefined,clueCount,region,area.ship,zone);
      worldRef.current=world;
    } catch {
      setCameraError("無法啟動 3D 畫面。請在支援 WebGL 2 的瀏覽器開啟，並確認已啟用硬體加速。");
      return;
    }
    const bed = world.floor;
    const updateFish = createSchool((x,z,d)=>Math.min(world.clearance(x,z,d),world.floor(x,z)-d),world.layout,region.fish);
    let sediment=0;
    discover.current=()=>{
      if(discovered.current>clueCount||!world.observe(discovered.current))return "";
      const found=world.trail[discovered.current];
      discovered.current++;
      setDiscovery(discovered.current);
      setHint(0);
      return found ? `新線索：${found.label}。已標在導航圖。` : "已辨識沉船，請拍攝船身舊字，以及船尾探方的兩格文物。";
    };
    let frame = 0;
    let last = 0;
    let report = 0;
    let impactUntil = 0;
    let fishImpact = false;
    let contact = false;
    let unsafe=false;
    const keys=(event:KeyboardEvent)=>{
      if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||
        (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [contenteditable]")))return;
      if(event.code==="KeyM")setMode(value=>value==="camera"?"sonar":"camera");
      if(event.code==="KeyP")pingAction.current();
    };
    window.addEventListener("keydown",keys);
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
      const nx = p.x + Math.sin(p.yaw) * Math.max(-1, Math.min(1, thrust)) * dt * 4.6
        + Math.abs(thrust)*region.current*dt;
      const nz = p.z + Math.cos(p.yaw) * Math.max(-1, Math.min(1, thrust)) * dt * 4.6;
      const nd = Math.max(0, p.depth + Math.max(-1, Math.min(1, dive)) * dt * 2.8);
      const obstacles = world.clearance;
      const clearance = obstacles(p.x,p.z,p.depth);
      const floorContact = nd > bed(nx,nz)-.48 && (dive > 0 || !!thrust);
      const objectContact = world.blocks(p,nx,nz,nd);
      const fish = updateFish(dt,time,p);
      const fishContact = fish.some(({position:f}) => Math.hypot(f.x-nx,f.z-nz,f.y-nd) < .68);
      const hit = floorContact || objectContact || fishContact;
      if (hit && !contact) {
        audio.current?.event("impact");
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
        audio.current?.motion(Math.min(1,Math.hypot(thrust,dive,yaw*.3)),region.current);
        if(warning&&!unsafe&&!hit)audio.current?.event("warning");
        unsafe=Boolean(warning);
        const cell=`${Math.floor(p.x/10)},${Math.floor(p.z/10)}`;
        if(p.depth>8&&!surveyed.current.has(cell)){
          surveyed.current.add(cell);setExplored([...surveyed.current]);
        }
        setHud({depth:p.depth, heading, warning, pitch:Math.round(pitch/R), altitude:gap, hover, x:p.x, z:p.z});
        const aimTarget=aim.current;
        setTargetText(aimTarget ? `${aimTarget.cell} · ${aimTarget.distance.toFixed(1)} m${isEvidenceDistance(aimTarget.distance) ? " · 可拍證據" : ""}` : "");
        setControllerStatus(pad ? `手把已連線${profile ? "｜已校正" : ""} · 前後 ${Math.round(thrust*100)}% · 升降 ${Math.round(dive*100)}%` : "尚未讀到手把");
        report = time;
      }
      const churn=gap<2.5?Math.min(1,Math.abs(thrust)+Math.max(0,dive))*.65:0;
      sediment+=(churn-sediment)*(1-Math.exp(-dt*(churn>sediment?2:.48)));
      aim.current=world.render(p,pitch,lamp.current,fish,time,sediment);
      const actions={photo:!!pad?.buttons[0]?.pressed,light:!!pad?.buttons[1]?.pressed};
      const sonarButtons={mode:!!pad?.buttons[sonarBindings.current.mode]?.pressed,ping:!!pad?.buttons[sonarBindings.current.ping]?.pressed};
      if(driving&&sonarButtons.mode&&!previousSonarButtons.current.mode)setMode(value=>value==="camera"?"sonar":"camera");
      if(driving&&sonarButtons.ping&&!previousSonarButtons.current.ping)pingAction.current();
      previousSonarButtons.current=sonarButtons;
      if(driving&&actions.photo&&!gamepadActions.current.photo)photoAction.current();
      if(driving&&actions.light&&!gamepadActions.current.light)toggleLight();
      gamepadActions.current=actions;
      frame=requestAnimationFrame(shot);
    };
    frame=requestAnimationFrame(shot);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown",keys);
      worldRef.current=null;
      audio.current?.motion(0);
      discover.current=()=>"";
      world.dispose();
    };
  }, [area,zone,mapSeed,clueCount,region]);

  const goal=trail[discovery]??layout;
  const goalBearing=(Math.atan2(goal.x-hud.x,goal.z-hud.z)/R+360)%360;
  const sweep=difficulty==="expert"?90:difficulty==="guided"?22.5:45;

  return <section ref={simulator} className="rov-simulator" onPointerDownCapture={()=>{if(!audio.current?.running)startAudio();}} onKeyDownCapture={()=>{if(!audio.current?.running)startAudio();}}>
    <h2>船上 ROV 操控台{onComplete && area ? `｜${area.area}` : ""}</h2>
    {!area ? <>
      <p>選擇探索區域。ROV 從海平面 0 公尺出發，請學生按住手把 LT 自行下潛。</p>
      {assignedZone && <p><strong>{recipient}的指定海域：區域 {assignedZone}｜{surveys[assignedZone-1].area}</strong>。其他區域僅供示範模式使用。</p>}
      {!onComplete && <div className="rov-zones">
        <label>場景 Seed <input type="number" value={seed} min="0" max="99999" onChange={e=>setSeed(Math.max(0,Math.min(99999,Math.trunc(Number(e.target.value)||0))))} /></label>
        <label>線索數 <select value={clueCount} onChange={e=>setClueCount(Number(e.target.value))}>{[2,3,4].map(n=><option key={n}>{n}</option>)}</select></label>
        <label>難度 <select value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option value="guided">引導</option><option value="normal">標準</option><option value="expert">進階</option></select></label>
        <label><input type="checkbox" checked={fullMap} onChange={e=>setFullMap(e.target.checked)} /> 教師完整地圖</label>
      </div>}
      <div className="rov-area-picker">
        <figure>
          <div className="rov-area-map">
            <img src="/rov-area-map.png" width={748} height={736} alt="臺灣水下文化資產調查海域圖，六個探索區位於澎湖、綠島與馬祖圖框" />
            {areaPins.map(([x,y],i)=><button type="button" className="rov-area-pin" key={i}
              disabled={assignedZone !== undefined && assignedZone !== i+1}
              style={{left:`${x/748*100}%`,top:`${y/736*100}%`}}
              aria-label={`區域 ${i+1}：${surveys[i].area}`} title={surveys[i].area} onClick={()=>launch(i)}>{i+1}</button>)}
          </div>
          <figcaption>編號為教學選區示意，不是沉船的精確位置。</figcaption>
        </figure>
        <nav aria-label="探索區域清單">
          <strong>選擇六個教學海域之一</strong>
          {surveys.map(({area:name},i)=><button type="button" key={name} disabled={assignedZone !== undefined && assignedZone !== i+1} onClick={()=>launch(i)}>區域 {i+1}｜{name}</button>)}
        </nav>
      </div>
      <p>請記下選擇的探索區域。船身字樣是遊戲的辨識線索，不代表真實船體曾印有同樣的字樣；畫面也不是實址重建。</p>
    </> : <>
      <nav className="rov-zones" aria-label="ROV 影像模式">
        <button type="button" aria-pressed={mode==="camera"} onClick={()=>setMode("camera")}>水下影像 CAM 01</button>
        <button type="button" aria-pressed={mode==="sonar"} onClick={()=>setMode("sonar")}>聲納搜尋 SONAR</button>
      </nav>
      <div className={`rov-monitor rov-console ${hud.warning.startsWith("碰撞") ? "rov-impact" : ""}`}>
        <div className="rov-camera" style={{display:mode==="camera"?"block":"none"}}>
          <canvas ref={canvas} width={960} height={520} aria-label="ROV 即時水下影像" />
          <span className="rov-3d-reticle" aria-hidden="true">＋{targetText && <small>{targetText}</small>}</span>
          {cameraError && <p className="rov-warning" role="alert">{cameraError}</p>}
          <span className="rov-camera-label">{hud.depth < .05 ? "海平面 · 按住 LT 開始下潛" : "水下影像 · CAM 01"}</span>
          {hud.warning && <strong className="rov-warning" role="alert">{hud.warning}</strong>}
        </div>
        {mode==="sonar"&&<SonarPanel scan={scan} range={range} heading={hud.heading} x={hud.x} z={hud.z} onPing={()=>pingAction.current()} onRange={value=>{setRange(value);setScan(null);}} />}
        <aside className="rov-instruments" aria-label="航行儀表">
          <RovNavigation x={hud.x} z={hud.z} heading={hud.heading} explored={explored}
            search={hint>0&&discovery<=clueCount&&difficulty!=="expert"?{bearing:Math.round(goalBearing/sweep)*sweep,width:sweep}:undefined}
            discoveries={fullMap?trail:trail.slice(0,discovery)} wreck={fullMap||discovery>clueCount?layout:undefined} />
          <dl><div><dt>水深</dt><dd>{hud.depth.toFixed(1)} m</dd></div><div><dt>距海床</dt><dd>{hud.altitude.toFixed(1)} m</dd></div></dl>
          <div className="rov-compass" aria-label={`方位 ${hud.heading} 度`}>
            <div className="rov-compass-ring" style={{ transform: `rotate(${-hud.heading}deg)` }}>
              <span>北</span><span>東</span><span>南</span><span>西</span>
            </div>
            <output>{String(hud.heading).padStart(3,"0")}°</output>
          </div>
          <strong>{hud.depth < .05 ? "位於海面" : hud.hover ? "懸停" : "航行中"}</strong>
          <small>探照燈 {light ? "開" : "關"} · 照片 {shots.length}／3</small>
        </aside>
      </div>
      <section className="rov-evidence-tray" aria-label="探方照片確認">
        <strong aria-live="polite">調查證據：{shots.length}／3 張</strong>
        <div className="rov-zones">
          {["船身船名", "探方文物一", "探方文物二"].map((label,i) => {
            const shot = i===0 ? shots.find(shot=>shot.cell===hullPhotoCell) : shots.filter(shot=>shot.cell!==hullPhotoCell)[i-1];
            return shot ? <a key={i} href={shot.png} download={`ROV-區域${zone+1}-${shot.cell}.${shot.png.startsWith("data:image/jpeg") ? "jpg" : "png"}`}><img src={shot.png} alt={shot.cell+" 探方拍攝紀錄"} />下載 {shot.cell} 照片</a>
              : <p key={i}>{label}：尚未拍攝</p>;
          })}
        </div>
        <button type="button" disabled={mode !== "camera"} onClick={()=>photoAction.current()}>拍照（手把 A）</button>{" "}
        {onComplete && <button type="button" className="primary" disabled={shots.length !== 3 || sending || delivered} onClick={()=>{if(shotRef.current.length!==3)return;onComplete({zone:String(zone+1),artifactCells:shotRef.current.filter(shot=>shot.cell!==hullPhotoCell).map(shot=>shot.cell),photos:shotRef.current});}}>{delivered ? `已送達 ${recipient}` : sending ? "送出中…" : `送出三張證據給 ${recipient}`}</button>}
        {deliveryStatus && <p role="status">{deliveryStatus}</p>}
        <p role="status">{message || "開燈拍一張船身舊字，再拍兩格不同的探方文物；一般航拍不會覆蓋證據。"}</p>
      </section>
      <p>{controllerStatus}</p>
      <RovControllerGuide mode={bindings.mode} ping={bindings.ping} />
      {!audioRunning&&<button type="button" onClick={startAudio}>啟用 ROV 音效</button>}
      <details><summary>音效與聲納按鍵</summary>
        <label><input type="checkbox" checked={mix.musicEnabled} onChange={e=>updateMix({...mix,musicEnabled:e.target.checked})}/> 馬達運轉聲</label>{" "}
        <label><input type="checkbox" checked={mix.muted} onChange={e=>updateMix({...mix,muted:e.target.checked})}/> 全部靜音</label>
        <div className="rov-zones">{(["music","ambient","effects"] as const).map((key,index)=><label key={key}>
          {["馬達音量","環境音量","操作音量"][index]} <input type="range" min="0" max="1" step=".05" value={mix[key]} onChange={e=>updateMix({...mix,[key]:Number(e.target.value)})}/>
        </label>)}</div>
        <p>鍵盤 M 切換模式，P 發射聲納。</p>
        {(["mode","ping"] as const).map(key=><label key={key}>{key==="mode"?"切換模式":"發射聲納"}{" "}
          <select value={bindings[key]} onChange={e=>{
            const button=Number(e.target.value),other=key==="mode"?"ping":"mode";
            setBindings({...bindings,[key]:button,[other]:button===bindings[other]?bindings[key]:bindings[other]});
          }}>{[[2,"X"],[3,"Y"],[4,"LB"],[5,"RB"],[8,"檢視"],[9,"選單"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>{" "}
        </label>)}
      </details>
      <button type="button" onClick={calibrate}>{calibration ? "記錄這個方向" : "手把校正"}</button>
      {calibration ? <p role="status">請把「{calibrationSteps[calibration.bindings.length]}」推到底並保持，再用滑鼠點上方按鈕。</p> : <p>開始校正前，先放開兩支搖桿和扳機。</p>}
      <p>探索進度 {Math.min(discovery,clueCount)}／{clueCount} 線索 · {discovery>clueCount?"已定位沉船":"沉船未定位"}</p>
      <p>提示：{discovery>clueCount?"開燈繞船搜尋褪色舊字，再到船尾的白色探方拍下兩格文物。":
        hint===0?"下潛確認海床距離，開燈搜尋。把異常物件放進畫面，按 A 記錄。":
        `以目前位置向約 ${Math.round(goalBearing/(hint===1?sweep:sweep/2))*(hint===1?sweep:sweep/2)%360}° 搜尋${hint===2&&difficulty!=="expert"?`，下一個訊號約 ${Math.round(Math.hypot(goal.x-hud.x,goal.z-hud.z)/15)*15} m`:""}。`}</p>
      <button type="button" onClick={()=>setHint(Math.min(2,hint+1))}>下一個提示</button>{" "}
      <button type="button" onClick={()=>{if(window.confirm("返回區域選擇？已儲存的探方證據可在重選同區域後繼續使用。"))setZone(-1);}}>返回區域選擇</button>
      <p>探方方位：北在上，左西右東。北排 A1・A2・A3，南排 B1・B2・B3。</p>
      {latestPhoto && <figure className="rov-photo-preview"><img src={latestPhoto} alt="最近一次拍下的 ROV 水下影像" /><figcaption>最近一次快門預覽（不影響已保存的證據）</figcaption><a href={latestPhoto} download="ROV-水下照片.jpg">下載這張照片</a></figure>}
    </>}
  </section>;
}

function RovNavigation({x,z,heading,explored,discoveries,wreck,search}: {
  x:number;z:number;heading:number;explored:string[];
  discoveries:{x:number;z:number;label:string}[];wreck?:{x:number;z:number};search?:{bearing:number;width:number};
}) {
  const px=(value:number)=>110+value*.88;
  const py=(value:number)=>110-value*.88;
  return <figure className="rov-map-nav">
    <svg viewBox="0 0 220 220" role="img" aria-label="海域導航，北向在上，顯示航跡與已發現的線索">
      <rect x="22" y="22" width="176" height="176" rx="5" fill="#092233" stroke="#6a9cab" />
      {[20,40,60,80].map(m=><circle key={m} cx="110" cy="110" r={m*.88} fill="none" stroke="#446571" strokeDasharray="3 4" />)}
      {explored.map(id=>{
        const [a,b]=id.split(",").map(Number);
        return <rect key={id} x={px(a*10)} y={py((b+1)*10)} width="8.8" height="8.8" fill="#377785" opacity=".8" />;
      })}
      <text x="110" y="16" textAnchor="middle" fill="#ddf6ff" fontSize="13">北 N</text>
      {search&&<path d="M0 0 L-22 -32 Q0 -44 22 -32 Z" transform={`translate(${px(x)},${py(z)}) rotate(${search.bearing}) scale(${search.width/45},1)`} fill="#ffdc5240" stroke="#ffdc52" strokeDasharray="3 3"><title>提示方向，圖形長度不代表距離</title></path>}
      <circle cx="110" cy="110" r="3" fill="white"><title>投放點</title></circle>
      {discoveries.map((clue,i)=><circle key={clue.label} cx={px(clue.x)} cy={py(clue.z)} r="4" fill="#ffdc52"><title>{i+1}. {clue.label}</title></circle>)}
      {wreck && <rect x={px(wreck.x)-4} y={py(wreck.z)-4} width="8" height="8" fill="#ec9e6d"><title>沉船</title></rect>}
      <path d="M0 -9 L6 6 L0 3 L-6 6 Z" transform={`translate(${px(x)},${py(z)}) rotate(${heading})`} fill="#89e6f7" stroke="#081721" />
    </svg>
    <figcaption><strong>東 {x.toFixed(1)} m · 北 {z.toFixed(1)} m</strong><br />
      深色待探索 · 淺藍已航行 · 黃點線索
      {wreck&&<><br />橙標沉船 · 水平距離 {Math.hypot(x-wreck.x,z-wreck.z).toFixed(0)} m</>}
    </figcaption>
  </figure>;
}
