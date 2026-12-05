"use client";

import { useEffect, useRef, useState } from "react";

export default function TeamSelfie({ team, members, pledge }: { team: string; members: string; pledge: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const requestId = useRef(0);
  const [camera, setCamera] = useState<"off"|"starting"|"live">("off");
  const [photo, setPhoto] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => () => {
    requestId.current++;
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);

  function stopCamera() {
    requestId.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera("off");
  }

  async function startCamera() {
    const id = ++requestId.current;
    setNote("");
    setCamera("starting");
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode:"user", width:{ ideal:960 } }, audio:false });
      if (id !== requestId.current || !video.current) {
        next.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = next;
      video.current.srcObject = next;
      await video.current.play();
      if (id === requestId.current) { setPhoto(""); setCamera("live"); }
    } catch {
      if (id !== requestId.current) return;
      stopCamera();
      setNote("無法開啟相機。請確認瀏覽器的相機權限，或直接下載證書，不拍照也可以。");
    }
  }

  function capture() {
    const source = video.current;
    if (!source?.videoWidth || !source.videoHeight) { setNote("相機正在準備，請再試一次。"); return; }
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 600;
    const ink = canvas.getContext("2d");
    if (!ink) return;
    const scale = Math.min(source.videoWidth/800, source.videoHeight/600);
    const w = 800*scale, h = 600*scale;
    ink.translate(800,0);
    ink.scale(-1,1);
    ink.drawImage(source,(source.videoWidth-w)/2,(source.videoHeight-h)/2,w,h,0,0,800,600);
    setPhoto(canvas.toDataURL("image/jpeg", .86));
    setNote("");
    stopCamera();
  }

  return <section className="team-selfie" aria-labelledby="team-selfie-title">
    <div className="team-cert">
      <svg className="team-cert-radar" viewBox="0 0 300 300" aria-hidden="true">
        <g fill="none" stroke="currentColor">
          {[34,62,90,118,145].map(r=><circle key={r} cx="150" cy="150" r={r}/>)}
          {[0,30,60,90,120,150].map(angle=><path key={angle} d="M0 150h300" transform={`rotate(${angle} 150 150)`}/>)}
        </g>
      </svg>
      <svg className="team-cert-waves" viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({length:10},(_,i)=><path key={i} d={`M-20 ${36+i*13} C250 ${78+i*9} 360 ${15+i*12} 484 ${33+i*12} S715 ${101+i*11} 1020 ${27+i*13}`} />)}
      </svg>
      <header className="team-cert-heading">
        <strong>潛進海洋 ／ 海底檔案解密行動</strong>
        <span lang="en">UNDERWATER CULTURAL HERITAGE EXPEDITION</span>
        <h2 id="team-selfie-title">水下考古探險認證書</h2>
        <p><span lang="en">MISSION ACCOMPLISHED</span> ・ 任務完成</p>
      </header>
    <div className="team-selfie-layout">
      <figure className="team-cert-photo">
        <div className="team-selfie-frame">
          <video ref={video} hidden={camera==="off"} muted playsInline aria-label="小組自拍預覽" />
          {camera==="off" && (photo ? <img src={photo} alt="小組探險合影" /> : <p><strong>小組探險合影</strong><span lang="en">EXPEDITION CREW</span></p>)}
        </div>
        <figcaption><span lang="en">FIELD RECORD</span> ／ 小組任務紀念</figcaption>
      </figure>
      <dl className="team-selfie-details">
        <div><dt><span lang="en">EXPEDITION TEAM</span> ／ 小組隊名</dt><dd>{team || "尚未填寫隊名"}</dd></div>
        <div><dt><span lang="en">CREW MEMBERS</span> ／ 小組成員</dt><dd>{members || "尚未填寫成員"}</dd></div>
        <div><dt><span lang="en">OUR PLEDGE</span> ／ 海洋守護承諾</dt><dd>{pledge}</dd></div>
      </dl>
    </div>
      <footer className="team-cert-footer">
        <div><strong>以探索認識歷史，以行動守護海洋。</strong><small>完成水下考古學習任務 ・ 水下文化資產守護行動</small></div>
        <svg viewBox="0 0 100 100" role="img" aria-label="ROV 探險小組印章">
          <g fill="none" stroke="currentColor" strokeWidth="2"><circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="41"/><path d="M29 36h42v28H29zM29 50h42M43 36v28M57 36v28"/></g>
          <g fill="currentColor" fontSize="11" textAnchor="middle" fontWeight="700"><text x="50" y="29">ROV</text><text x="50" y="80">EXPLORER</text></g>
        </svg>
      </footer>
    </div>
    <div className="task-actions">
      {camera==="live" ? <>
        <button type="button" className="primary" onClick={capture}>拍下合照</button>
        <button type="button" className="secondary" onClick={stopCamera}>關閉相機</button>
      </> : camera==="starting" ? <button type="button" className="secondary" onClick={stopCamera}>取消開啟相機</button> :
        <button type="button" className="primary" onClick={()=>void startCamera()}>{photo?"重新自拍":"開啟相機"}</button>}
    </div>
    <p role="status">{note || "自拍為自選。照片只留在目前這個畫面，不上傳；拍完會自動關閉相機。"}</p>
  </section>;
}
