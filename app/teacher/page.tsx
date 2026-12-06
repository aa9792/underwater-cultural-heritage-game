"use client";

import { useEffect, useState } from "react";
import { ClassroomGuide, CourseSchedule } from "../ClassroomGuide";
import RovSimulator from "../RovSimulator";
import CheckInWall from "./CheckInWall";
import StudentPreviewPanel from "./StudentPreviewPanel";
import { classroomLevels, isClassroomLevel, levels, type LearningLevel } from "../../lib/learningLevels";
import type { RovEvidence } from "../../lib/rov3d/handoff";
import { artifactCaseFor } from "../../lib/artifactCases";
import { groupNames, groupRoundSchedules, groupRoutes, groupTaskSequences } from "../../lib/groupRoutes";

type GroupProgress = {
  group: string;
  teamName: string;
  members: string;
  completed: string[];
  updatedAt: string;
  rovEvidenceSent?: boolean;
};

const taskNames: Record<string, string> = {
  image: "影像",
  heritage: "時間膠囊",
  tools: "工具",
  rov: "ROV",
  morse: "電報",
  artifact: "文物",
};

export default function TeacherPage() {
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [groups, setGroups] = useState<GroupProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [teacherView, setTeacherView] = useState<"progress" | "classroom" | "schedule" | "rov" | "check-in" | "preview">("progress");
  const [sessionNumber, setSessionNumber] = useState(1);
  const [level, setLevel] = useState<LearningLevel>("legacy");
  const [newLevel, setNewLevel] = useState("");
  const [startingSession, setStartingSession] = useState(false);
  const [rovGroup, setRovGroup] = useState("");
  const [rovSending, setRovSending] = useState(false);
  const [rovFeedback, setRovFeedback] = useState("");
  const [rovDelivered, setRovDelivered] = useState("");

  async function sendEvidence(evidence: RovEvidence) {
    if (!rovGroup || rovSending || !window.confirm(`確定將這三張證據送給第 ${sessionNumber} 場的${rovGroup}？`)) return;
    setRovSending(true);
    setRovFeedback("");
    try {
      const response = await fetch("/api/rov-evidence/", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: rovGroup, session: sessionNumber, evidence }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "送出失敗。");
      setRovDelivered(`${sessionNumber}:${rovGroup}`);
      setRovFeedback(`已送達${rovGroup}。請學生回自己的平板作答。`);
      void loadProgress();
    } catch (error) {
      setRovFeedback(error instanceof Error ? error.message : "傳送失敗，請重試。");
    } finally { setRovSending(false); }
  }

  const loadProgress = async () => {
    setLoading(true);
    try {
      const [response, sessionResponse] = await Promise.all([
        fetch("/api/progress/", { cache: "no-store" }),
        fetch("/api/session/", { cache: "no-store" }),
      ]);
      if (response.status === 401) {
        setAuthenticated(false);
        setGroups([]);
        return;
      }
      if (!response.ok) throw new Error("讀取失敗");
      const data = (await response.json()) as { groups?: GroupProgress[] };
      setGroups(data.groups ?? []);
      if (sessionResponse.ok) {
        const session = (await sessionResponse.json()) as { sessionNumber?: number; level?: string };
        setSessionNumber(session.sessionNumber ?? 1);
        setLevel(isClassroomLevel(session.level) ? session.level : "legacy");
      }
      setAuthenticated(true);
      setError("");
    } catch {
      setError("暫時無法讀取進度，請稍後再試。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProgress();
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    const timer = window.setInterval(loadProgress, 5000);
    return () => window.clearInterval(timer);
  }, [authenticated]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/teacher-login/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!response.ok) {
      const details = await response.json().catch(() => null) as { error?: string } | null;
      setError(response.status === 401 ? "教師密碼不正確。" : details?.error || "登入服務暫時無法使用，請稍後再試。");
      return;
    }
    setPassword("");
    await loadProgress();
  };

  const logout = async () => {
    await fetch("/api/teacher-logout/", { method: "POST" });
    setAuthenticated(false);
    setGroups([]);
  };

  const startNewSession = async () => {
    if (!isClassroomLevel(newLevel) || !window.confirm(`確定要開始「${levels[newLevel]}」新場次嗎？目前六組的隊名、成員與闖關進度會重置，歷史打卡照不受影響。`)) return;
    setStartingSession(true);
    setError("");
    try {
      const response = await fetch("/api/session/", { method: "POST", headers: { "Content-Type":"application/json" }, body: JSON.stringify({ level:newLevel }) });
      if (!response.ok) throw new Error("start failed");
      const data = (await response.json()) as { sessionNumber: number };
      setSessionNumber(data.sessionNumber);
      setLevel(newLevel);
      setNewLevel("");
      setGroups([]);
    } catch {
      setError("無法建立新場次，請稍後再試。");
    } finally {
      setStartingSession(false);
    }
  };

  if (!authenticated) {
    return (
      <main className="teacher-login">
        <form onSubmit={login}>
          <span>TEACHER ACCESS ONLY</span>
          <h1>教師即時總覽</h1>
          <p>此頁面只提供教師查看六組即時進度。</p>
          <label>
            <b>教師密碼</b>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" autoFocus />
          </label>
          {error ? <div>{error}</div> : null}
          <button type="submit">登入教師頁面</button>
          <a href="/">返回學生學習網站</a>
        </form>
      </main>
    );
  }

  return (
    <main className={`teacher-dashboard teacher-page${teacherView === "rov" ? " teacher-rov-view" : ""}`}>
      <header>
        <div>
          <span>LIVE CLASSROOM VIEW</span>
          <h1>教師專用頁面</h1>
          {teacherView === "progress" && <p>目前活動場次：<b>第 {sessionNumber} 場｜{levels[level]}</b>　學生過關後自動同步。</p>}
        </div>
        <div className="teacher-controls">
          {teacherView === "progress" && <>
          <b className={loading ? "updating" : ""}>{loading ? "更新中…" : "● 即時連線"}</b>
          <label>新場次年段 <select value={newLevel} disabled={startingSession} onChange={event => setNewLevel(event.target.value)}>
            <option value="">請選擇年段</option>
            {classroomLevels.map(item => <option key={item} value={item}>{levels[item]}</option>)}
          </select></label>
          <button className="new-session-button" onClick={() => void startNewSession()} disabled={startingSession || !newLevel}>
            {startingSession ? "建立中…" : "＋ 開始新場次"}
          </button>
          <button onClick={() => void loadProgress()}>立即更新</button>
          </>}
          <button onClick={() => void logout()}>登出</button>
        </div>
      </header>
      <nav className="teacher-controls teacher-view-nav" aria-label="教師頁面分頁">
        <button type="button" aria-pressed={teacherView === "progress"} onClick={() => setTeacherView("progress")}>即時總覽</button>
        <button type="button" aria-pressed={teacherView === "classroom"} onClick={() => setTeacherView("classroom")}>課堂學習</button>
        <a className="secondary inline-link" href="https://ocean-classroom-wall.janejane87925186.chatgpt.site/#teacher" target="_blank" rel="noreferrer">課堂任務牆｜備課與派發</a>
        <button type="button" aria-pressed={teacherView === "schedule"} onClick={() => setTeacherView("schedule")}>課程流程</button>
        <button type="button" aria-pressed={teacherView === "check-in"} onClick={() => setTeacherView("check-in")}>打卡牆</button>
        <button type="button" aria-pressed={teacherView === "preview"} onClick={() => setTeacherView("preview")}>學生畫面預覽</button>
        <button type="button" aria-pressed={teacherView === "rov"} onClick={() => {
          if (teacherView !== "rov") {
            setTeacherView("rov");
            window.scrollTo({ top: 0, behavior: "instant" });
          }
        }}>ROV 模擬</button>
      </nav>
      {error ? <div className="teacher-error">{error}</div> : null}
      {teacherView === "preview" ? <StudentPreviewPanel currentLevel={level} /> : teacherView === "check-in" ? <CheckInWall /> : teacherView === "rov" ? <>
        <div className="teacher-rov-handoff">
          <label>第 {sessionNumber} 場｜證據接收組別{" "}
            <select value={rovGroup} disabled={rovSending} onChange={event=>{
              if (rovGroup && !window.confirm("更換組別會開始新的航行，確定更換？")) return;
              setRovGroup(event.target.value);
              setRovFeedback("");
            }}>
              <option value="">示範模式（不送照片）</option>
              {groupNames.map(name=>{
                const group=groups.find(group=>group.group===name);
                return <option key={name} value={name} disabled={!group && name!==rovGroup}>{name}{!group?"（未登記）":group.rovEvidenceSent?"（已送達）":group.teamName?`｜${group.teamName}`:""}</option>;
              })}
            </select>
          </label>
          <small>先選小組，再拍一張船名和兩格不同的文物。</small>
          <small>請依現場排隊順序操作。送出照片後，請本組到沙盒區或回平板作答，讓下一組接手。</small>
          {rovGroup && groups.some(group => group.group === rovGroup && group.rovEvidenceSent) && <p>
            <a href={`/api/rov-evidence/?${new URLSearchParams({ group: rovGroup, session: String(sessionNumber), sandbox: "1" })}`} target="_blank" rel="noreferrer">查看本組沙盒照片（上傳後可看）</a>
          </p>}
        </div>
        <RovSimulator key={`${sessionNumber}:${rovGroup}`} recipient={rovGroup} sending={rovSending} deliveryStatus={rovFeedback}
          assignedZone={artifactCaseFor(sessionNumber,rovGroup)?.zone}
          delivered={rovDelivered===`${sessionNumber}:${rovGroup}`||groups.some(group=>group.group===rovGroup&&group.rovEvidenceSent)}
          onComplete={rovGroup ? evidence=>void sendEvidence(evidence) : undefined} />
      </> : teacherView === "schedule" ? <CourseSchedule /> : teacherView === "classroom" ? (
        <ClassroomGuide missionLink={<a className="primary inline-link" href="/#briefing" target="_blank" rel="noreferrer">另開學生任務簡報</a>} />
      ) : <div className="teacher-groups">
        {groupNames.map((groupName) => {
          const progress = groups.find((item) => item.group === groupName);
          const completedTasks = progress?.completed ?? [];
          const sequence = groupTaskSequences[groupName];
          const currentTaskId = sequence.find((taskId) => !completedTasks.includes(taskId));
          const groupColorClass = `group-${groupRoutes[groupName].color}`;
          return (
            <section key={groupName} className={groupColorClass}>
              <div className="teacher-group-head">
                <div>
                  <span>{groupName}</span>
                  <strong>{progress?.teamName || "尚未命名"}</strong>
                  <small><b>成員：</b>{progress?.members || "等待學生填寫"}</small>
                  {completedTasks.length === 6 ? (
                    <div style={{ marginTop: "6px", color: "#166534", fontWeight: 800, fontSize: "12px" }}>
                      🏆 已完成 6 關解密（已解鎖專屬證書）
                    </div>
                  ) : null}
                </div>
                <b>{completedTasks.length}<i>／6</i></b>
              </div>
              <div className="teacher-route">
                {sequence.map((taskId) => {
                  const done = completedTasks.includes(taskId);
                  const current = taskId === currentTaskId;
                  return (
                    <div key={taskId} className={`${done ? "done" : ""} ${current ? "current" : ""}`}>
                      <span>第 {groupRoundSchedules[groupName].indexOf(taskId) + 1} 輪</span>
                      <b>{taskNames[taskId]}</b>
                      <i>{done ? "✓" : current ? "進行中" : "鎖"}</i>
                    </div>
                  );
                })}
              </div>
              <p>{progress?.updatedAt ? `最後同步：${new Date(progress.updatedAt).toLocaleString("zh-TW")}` : "尚無同步紀錄"}</p>
            </section>
          );
        })}
      </div>}
    </main>
  );
}
