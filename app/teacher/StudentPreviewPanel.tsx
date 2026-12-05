"use client";

import { useState } from "react";
import StudentGame from "../StudentGame";
import { classroomLevels, levels, type LearningLevel } from "../../lib/learningLevels";
import type { StudentPreview } from "../../lib/studentPreview";

const stations = [
  ["rov","ROV 海底定位"],["artifact","文物鑑識與保存"],["final","最終結案"],
  ["image","影像偵察"],["heritage","沉沒的時間膠囊"],["tools","考古工具箱"],["morse","電報解密"],
  ["briefing","任務開場"],["record","小組紀錄板"],
] as const;

export default function StudentPreviewPanel({ currentLevel }: { currentLevel: LearningLevel }) {
  const [level,setLevel] = useState<LearningLevel>(currentLevel === "legacy" ? "elementary" : currentLevel);
  const [station,setStation] = useState("rov");
  const [photos,setPhotos] = useState(true);
  const [finalView,setFinalView] = useState<StudentPreview["finalView"]>("questions");
  const [revision,setRevision] = useState(0);
  const preview = { level,station,photos,finalView };
  return <section className="teacher-student-preview" aria-labelledby="student-preview-title">
    <h2 id="student-preview-title">學生畫面預覽</h2>
    <p>可直接跳到任務試填。此處只用示範組別和示意照片；不占組別、不留過關進度、不上傳打卡。</p>
    <div className="student-preview-controls">
      <label>年段 <select value={level} onChange={event=>setLevel(event.target.value as LearningLevel)}>
        {[...classroomLevels,"legacy" as const].map(item=><option key={item} value={item}>{levels[item]}</option>)}
      </select></label>
      <label>關卡／畫面 <select value={station} onChange={event=>setStation(event.target.value)}>
        {stations.map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
      {station==="rov" && <label>證據狀態 <select value={photos ? "received" : "waiting"} onChange={event=>setPhotos(event.target.value==="received")}>
        <option value="waiting">等待老師送照</option><option value="received">已收到三張示範照片</option>
      </select></label>}
      {station==="final" && <label>結案畫面 <select value={finalView} onChange={event=>setFinalView(event.target.value as StudentPreview["finalView"])}>
        <option value="questions">作答</option><option value="passed">通關與證書</option><option value="selfie">自拍打卡</option>
      </select></label>}
      <button type="button" className="secondary" onClick={()=>setRevision(x=>x+1)}>清除預覽試填</button>
    </div>
    <StudentGame key={JSON.stringify([level,station,photos,finalView,revision])} preview={preview} />
  </section>;
}
