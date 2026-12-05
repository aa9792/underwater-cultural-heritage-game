"use client";

import { useEffect, useRef, useState } from "react";
import { groupNames } from "../lib/groupRoutes";

export default function TeamSelfie({ team, members, pledge, group, session, claimant, preview = false }: {
  team: string; members: string; pledge: string; group: string; session?: number | null; claimant: string; preview?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const requestId = useRef(0);
  const [camera, setCamera] = useState<"off"|"starting"|"live">("off");
  const [photo, setPhoto] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function upload() {
    const index = groupNames.findIndex(name => name === group) + 1;
    if (preview || !photo || !consent || !session || !index || !claimant || saving || saved) return;
    setSaving(true);
    setNote("");
    try {
      const body = await (await fetch(photo)).blob();
      const result = await fetch(`/api/check-in/?session=${session}&group=${index}`, {
        method: "POST", headers: { "Content-Type": "image/jpeg", "X-Group-Claimant": claimant,
          "X-Check-In-Pledge": encodeURIComponent(pledge) }, body,
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error);
      setSaved(true);
      setNote("打卡完成！教師已可在打卡牆查看。");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "上傳失敗，請稍後再試。");
    } finally { setSaving(false); }
  }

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
    const large = canvas.toDataURL("image/jpeg", .82);
    setPhoto(large.length < 655_000 ? large : canvas.toDataURL("image/jpeg", .60));
    setConsent(false);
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
        <h2 id="team-selfie-title" tabIndex={-1}>水下考古探險認證書</h2>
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
        <button type="button" className="primary" disabled={saving || saved} onClick={()=>void startCamera()}>{photo?"重新自拍":"開啟相機"}</button>}
    </div>
    {photo && camera === "off" && !saved && !preview && <div className="check-in-upload">
      <label><input type="checkbox" checked={consent} disabled={saving} onChange={event => setConsent(event.target.checked)} /> 已依老師指示確認可以留存合照、隊名、成員姓名與守護承諾。</label>
      <button type="button" className="primary" disabled={!consent || saving || !session} onClick={() => void upload()}>{saving ? "上傳中…" : "上傳完整紀念卡"}</button>
    </div>}
    <p role="status">{note || (preview ? "教師預覽：可試拍，照片只暫存在這個畫面，不會上傳。" : "打卡是自選，不影響領證。上傳後，合照、隊名、成員姓名和守護承諾會一起保存，僅供教師跨場次查看，不公開。")}</p>
  </section>;
}
