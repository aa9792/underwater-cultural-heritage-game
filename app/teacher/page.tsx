"use client";

import { useEffect, useState } from "react";

type GroupProgress = {
  group: string;
  teamName: string;
  members: string;
  completed: string[];
  updatedAt: string;
};

const groupTaskSequences: Record<string, string[]> = {
  藍組: ["rov", "tools", "artifact", "morse", "image", "heritage"],
  黃組: ["image", "heritage", "rov", "tools", "artifact", "morse"],
  紅組: ["morse", "image", "heritage", "rov", "tools", "artifact"],
  綠組: ["tools", "artifact", "morse", "image", "heritage", "rov"],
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

  const loadProgress = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/progress/", { cache: "no-store" });
      if (response.status === 401) {
        setAuthenticated(false);
        setGroups([]);
        return;
      }
      if (!response.ok) throw new Error("讀取失敗");
      const data = (await response.json()) as { groups?: GroupProgress[] };
      setGroups(data.groups ?? []);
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
      setError("教師密碼不正確。");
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

  if (!authenticated) {
    return (
      <main className="teacher-login">
        <form onSubmit={login}>
          <span>TEACHER ACCESS ONLY</span>
          <h1>教師即時總覽</h1>
          <p>此頁面只提供教師查看四組即時進度。</p>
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

  const groupNames = ["藍組", "黃組", "紅組", "綠組"];
  return (
    <main className="teacher-dashboard teacher-page">
      <header>
        <div>
          <span>LIVE CLASSROOM VIEW</span>
          <h1>教師即時進度總覽</h1>
          <p>學生過關後自動同步；本頁每5秒更新一次。</p>
        </div>
        <div className="teacher-controls">
          <b className={loading ? "updating" : ""}>{loading ? "更新中…" : "● 即時連線"}</b>
          <button onClick={() => void loadProgress()}>立即更新</button>
          <button onClick={() => void logout()}>登出</button>
        </div>
      </header>
      {error ? <div className="teacher-error">{error}</div> : null}
      <div className="teacher-groups">
        {groupNames.map((groupName) => {
          const progress = groups.find((item) => item.group === groupName);
          const completedTasks = progress?.completed ?? [];
          const sequence = groupTaskSequences[groupName];
          const currentTaskId = sequence.find((taskId) => !completedTasks.includes(taskId));
          const groupColorClass =
            groupName === "藍組" ? "group-blue" :
            groupName === "黃組" ? "group-yellow" :
            groupName === "紅組" ? "group-red" :
            "group-green";
          return (
            <section key={groupName} className={groupColorClass}>
              <div className="teacher-group-head">
                <div>
                  <span>{groupName}</span>
                  <strong>{progress?.teamName || "尚未命名"}</strong>
                  <small><b>成員：</b>{progress?.members || "等待學生填寫"}</small>
                </div>
                <b>{completedTasks.length}<i>／6</i></b>
              </div>
              <div className="teacher-route">
                {sequence.map((taskId, index) => {
                  const done = completedTasks.includes(taskId);
                  const current = taskId === currentTaskId;
                  return (
                    <div key={taskId} className={`${done ? "done" : ""} ${current ? "current" : ""}`}>
                      <span>{index + 1}</span>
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
      </div>
    </main>
  );
}
