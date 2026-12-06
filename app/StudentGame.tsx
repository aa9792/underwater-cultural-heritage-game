"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CertificateStudio from "./CertificateStudio";
import RovStudentControls from "./RovStudentControls";
import TeamSelfie from "./TeamSelfie";
import { artifactCaseFor } from "../lib/artifactCases";
import { historyQuestions, shipHistories } from "../lib/shipHistories";
import { previewEvidence, previewZone, type StudentPreview } from "../lib/studentPreview";
import { contextLink, evidenceLimit, evidenceLink, finalEvidenceError, isClassroomLevel, levels, nextEvidence, safePledge, unsafePledge, type LearningLevel } from "../lib/learningLevels";
import type { RovEvidence } from "../lib/rov3d/handoff";
import { ClassroomGuide, SandBoxGuide } from "./ClassroomGuide";
import { playSuccessChime, playVictoryFanfare, playMorseSequence } from "./audio";
import { groupNames, groupRoundSchedules, groupTaskSequences, roundNumbers } from "../lib/groupRoutes";
import { checkSurvey, surveyCells, surveys } from "../lib/rov3d/survey";

type Answers = Record<string, string>;
const tasks = [
  { id: "image", label: "影像偵察", short: "影像", fragment: "影像座標", icon: "◉" },
  { id: "heritage", label: "文化資產", short: "資產", fragment: "時間膠囊", icon: "◇" },
  { id: "tools", label: "考古工具", short: "工具", fragment: "調查流程", icon: "⌁" },
  { id: "rov", label: "ROV任務", short: "ROV", fragment: "海底定位", icon: "⊕" },
  { id: "morse", label: "電報解密", short: "電報", fragment: "緊急情報", icon: "•••" },
  { id: "artifact", label: "文物鑑識", short: "文物", fragment: "文物證據", icon: "⬡" },
] as const;

const tabs = [
  { id: "classroom", label: "課堂學習", short: "課堂" },
  { id: "briefing", label: "任務簡報", short: "簡報" },
  ...tasks,
  { id: "record", label: "小組紀錄板", short: "紀錄板" },
  { id: "final", label: "最終檔案", short: "結案" },
];

const stationNames: Record<string, string> = {
  review: "整理紀錄／換站",
  rov: "ROV海底定位",
  image: "影像偵察",
  heritage: "時間膠囊",
  tools: "考古工具箱",
  artifact: "文物鑑識",
  morse: "大清電報解密",
};

const imageEvidenceAnswers = ["木造沉船船體", "水下ROV", "兩名調查潛水員", "陶瓷碗盤", "玻璃瓶", "成堆硬幣"];
const normalizeEvidence = (items: string[]) => [...items].sort((a, b) => a.localeCompare(b, "zh-Hant")).join("|");

const toolMemoryCards = [
  { id: "sss-name", pair: "sss", kind: "工具名稱", text: "側掃聲納（SSS）", symbol: "", image: "/tool-cards/sss.jpg" },
  { id: "sss-use", pair: "sss", kind: "功能", text: "用反射聲波顯示目標與海床地貌", symbol: "聲", image: "" },
  { id: "mbes-name", pair: "mbes", kind: "工具名稱", text: "多音束測深系統（MBES）", symbol: "", image: "/tool-cards/mbes.jpg" },
  { id: "mbes-use", pair: "mbes", kind: "功能", text: "探測海底地形與特徵物，建立虛擬海底場景", symbol: "深", image: "" },
  { id: "sbp-name", pair: "sbp", kind: "工具名稱", text: "地層剖面儀（SBP）", symbol: "", image: "/tool-cards/sbp.jpg" },
  { id: "sbp-use", pair: "sbp", kind: "功能", text: "探測海域地層剖面，了解地層特性與分布", symbol: "層", image: "" },
  { id: "mag-name", pair: "mag", kind: "工具名稱", text: "磁力探測儀（MAG）", symbol: "", image: "/tool-cards/mag.jpg" },
  { id: "mag-use", pair: "mag", kind: "功能", text: "量測磁力異常，判斷海底金屬物體的位置", symbol: "磁", image: "" },
  { id: "rov-name", pair: "rov", kind: "工具名稱", text: "水下遙控無人載具（ROV）", symbol: "", image: "/tool-cards/rov.jpg" },
  { id: "rov-use", pair: "rov", kind: "功能", text: "由岸上或工作母船操控，進行海底觀測與探樣", symbol: "控", image: "" },
  { id: "arch-name", pair: "arch", kind: "人員", text: "水下考古人員", symbol: "人", image: "" },
  { id: "arch-use", pair: "arch", kind: "任務", text: "具備考古知識與經驗，是團隊的小隊長", symbol: "隊", image: "" },
] as const;
const toolMemoryAnswer = ["arch", "mag", "mbes", "rov", "sbp", "sss"].join("|");

function RovEvidencePhotos({ evidence, demo = false }: { evidence: RovEvidence | null; demo?: boolean }) {
  if (!evidence) return <p>目前沒有關主送出的 ROV 照片。</p>;
  return <div className="rov-received-photos" aria-label="關主送出的 ROV 照片">
    {evidence.photos.map(photo => <figure key={photo.cell}>
      {demo ? <img src={photo.png} alt={`示範影像：${photo.cell}`} /> : <a href={photo.png} download={`ROV-${photo.cell}.jpg`} aria-label={photo.cell === "船名" ? "下載船名照片" : "下載文物照片"}>
        <img src={photo.png} alt={photo.cell === "船名" ? "船身船名照片" : "探方文物照片"} />
      </a>}
      <figcaption>{photo.cell === "船名" ? "船身船名" : "探方文物"}</figcaption>
    </figure>)}
  </div>;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      )}
    </label>
  );
}

function Choice({
  value,
  answer,
  options,
  onChange,
}: {
  value: string;
  answer?: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="choice-grid">
      {options.map((option) => (
        <button
          type="button"
          key={option}
          className={`choice ${value === option ? "selected" : ""}`}
          onClick={() => onChange(option)}
          aria-pressed={value === option}
        >
          <span className="choice-dot" />
          {option}
          {value === option && answer === option ? <span className="choice-check">✓</span> : null}
        </button>
      ))}
    </div>
  );
}

function EvidenceSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const selected = value ? value.split("|") : [];
  const toggle = (option: string) => {
    const next = selected.includes(option)
      ? selected.filter((item) => item !== option)
      : [...selected, option];
    onChange(normalizeEvidence(next));
  };
  return (
    <div className="evidence-select">
      {options.map((option, index) => (
        <button
          type="button"
          key={option}
          className={selected.includes(option) ? "selected" : ""}
          onClick={() => toggle(option)}
          aria-pressed={selected.includes(option)}
        >
          <span>{String(index + 1).padStart(2, "0")}</span>
          <b>{option}</b>
          <i>{selected.includes(option) ? "已鎖定" : "待判讀"}</i>
        </button>
      ))}
    </div>
  );
}

export default function StudentGame({ preview }: { preview?: StudentPreview }) {
  const [active, setActive] = useState(preview?.station ?? "classroom");
  const [answers, setAnswers] = useState<Answers>(() => preview ? {
    teamGroup:groupNames[0], teamName:"示範調查隊", members:"示範成員甲、示範成員乙、示範成員丙",
    ...(preview.finalView === "questions" ? {} : { finalPledge:safePledge, finalShip:surveys[previewZone-1].ship }),
  } : {});
  const [completed, setCompleted] = useState<string[]>(() => preview?.station === "final" ? tasks.map(task=>task.id) : preview?.station === "artifact" ? ["rov"] : []);
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [imageHints, setImageHints] = useState(0);
  const [imageZoom, setImageZoom] = useState(false);
  const [openToolCards, setOpenToolCards] = useState<string[]>([]);
  const [toolCardsLocked, setToolCardsLocked] = useState(false);
  const [shuffledToolCards, setShuffledToolCards] = useState([...toolMemoryCards]);
  const [syncStatus, setSyncStatus] = useState("");
  const [sessionNumber, setSessionNumber] = useState<number | null>(preview ? 1 : null);
  const [level, setLevel] = useState<LearningLevel>(preview?.level ?? "legacy");
  const sessionRef = useRef<number | null>(null);
  const [occupiedGroups, setOccupiedGroups] = useState<string[]>([]);
  const [claimedGroup, setClaimedGroup] = useState<string>(preview ? groupNames[0] : "");
  const [groupNotice, setGroupNotice] = useState("");
  const [claiming, setClaiming] = useState(false);
  const claimInFlight = useRef(false);

  function deviceClaimant() {
    if (preview) return "";
    const key = "deep-sea-group-claimant";
    const stored = localStorage.getItem(key);
    if (stored) return stored;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  }
  const [morsePlaying, setMorsePlaying] = useState(false);
  const morseCancelRef = useRef<(() => void) | null>(null);

  const toggleMorseAudio = () => {
    if (morsePlaying) {
      if (morseCancelRef.current) morseCancelRef.current();
      morseCancelRef.current = null;
      setMorsePlaying(false);
      return;
    }
    setMorsePlaying(true);
    morseCancelRef.current = playMorseSequence(
      "... --- ... / ... .. -. -.- .. -. --.",
      undefined,
      () => {
        setMorsePlaying(false);
        morseCancelRef.current = null;
      }
    );
  };

  const audioRef = useRef<{
    context: AudioContext;
    master: GainNode;
    timers: number[];
    sources: AudioScheduledSourceNode[];
  } | null>(null);

  const startMusic = async () => {
    if (audioRef.current) {
      await audioRef.current.context.resume();
      const now = audioRef.current.context.currentTime;
      audioRef.current.master.gain.cancelScheduledValues(now);
      audioRef.current.master.gain.linearRampToValueAtTime(0.075, now + 0.7);
      setMusicOn(true);
      setAudioReady(true);
      return;
    }

    const AudioContextClass = window.AudioContext;
    const context = new AudioContextClass();
    await context.resume();
    const master = context.createGain();
    master.gain.setValueAtTime(0.0001, context.currentTime);
    master.gain.exponentialRampToValueAtTime(0.075, context.currentTime + 1.5);
    master.connect(context.destination);

    const ambience = context.createBiquadFilter();
    ambience.type = "lowpass";
    ambience.frequency.value = 480;
    ambience.Q.value = 1.2;
    ambience.connect(master);

    const padGain = context.createGain();
    padGain.gain.value = 0.32;
    padGain.connect(ambience);
    const sources: AudioScheduledSourceNode[] = [];
    [65.41, 98, 130.81].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = index === 1 ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index * 5 - 4;
      gain.gain.value = index === 0 ? 0.5 : 0.18;
      oscillator.connect(gain).connect(padGain);
      oscillator.start();
      sources.push(oscillator);
    });

    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = 0.075;
    lfoGain.gain.value = 0.12;
    lfo.connect(lfoGain).connect(padGain.gain);
    lfo.start();
    sources.push(lfo);

    const makeSonar = () => {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, now);
      oscillator.frequency.exponentialRampToValueAtTime(360, now + 1.4);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.17, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      oscillator.connect(gain).connect(master);
      oscillator.start(now);
      oscillator.stop(now + 1.6);
    };

    const makeBubble = () => {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      const base = 310 + Math.random() * 300;
      oscillator.frequency.setValueAtTime(base, now);
      oscillator.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      oscillator.connect(gain).connect(master);
      oscillator.start(now);
      oscillator.stop(now + 0.25);
    };

    makeSonar();
    const timers = [
      window.setInterval(makeSonar, 7200),
      window.setInterval(makeBubble, 1350),
    ];
    audioRef.current = { context, master, timers, sources };
    setMusicOn(true);
    setAudioReady(true);
  };

  const toggleMusic = async () => {
    if (!audioRef.current) {
      await startMusic();
      return;
    }
    const { context, master } = audioRef.current;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    if (musicOn) {
      master.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      setMusicOn(false);
    } else {
      await context.resume();
      master.gain.linearRampToValueAtTime(0.075, now + 0.6);
      setMusicOn(true);
      setAudioReady(true);
    }
  };

  useEffect(() => {
    if (preview) return;
    const saved = localStorage.getItem("deep-sea-learning-state-v7");
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setAnswers(data.answers ?? {});
        setCompleted(data.completed ?? []);
        setLevel(isClassroomLevel(data.level) ? data.level : "legacy");
      } catch {
        localStorage.removeItem("deep-sea-learning-state-v7");
      }
    }
    const hash = window.location.hash.replace("#", "");
    if (tabs.some((tab) => tab.id === hash)) setActive(hash);
    setShuffledToolCards((cards) => {
      const shuffled = [...cards];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
      }
      return shuffled;
    });
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (preview || !loaded || sessionNumber === null) return;
    localStorage.setItem("deep-sea-learning-state-v7", JSON.stringify({ answers, completed, sessionNumber, level }));
  }, [answers, completed, sessionNumber, loaded, level]);

  useEffect(() => {
    if (preview || !loaded) return;
    let activeCheck = true;
    const checkSession = async () => {
      try {
        const response = await fetch("/api/session/", { cache: "no-store", headers: { "X-Group-Claimant": deviceClaimant() } });
        if (!response.ok) return;
        const data = (await response.json()) as { sessionNumber?: number; occupied?: string[]; ownGroup?: string; level?: string };
        const remoteSession = data.sessionNumber;
        if (!remoteSession || !activeCheck) return;

        let storedSession: number | null = null;
        const saved = localStorage.getItem("deep-sea-learning-state-v7");
        if (saved) {
          try {
            const parsed = JSON.parse(saved) as { sessionNumber?: number | null };
            storedSession = typeof parsed.sessionNumber === "number" ? parsed.sessionNumber : null;
          } catch { /* ignore invalid local state */ }
        }

        if (storedSession !== null && storedSession !== remoteSession) {
          setClaimedGroup("");
          setGroupNotice("");
          setAnswers({});
          setCompleted([]);
          setMessage(`教師已開啟第 ${remoteSession} 場活動，舊紀錄已清除，請重新填寫小組資料。`);
          setSyncStatus("");
          setActive("briefing");
          window.location.hash = "briefing";
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        sessionRef.current = remoteSession;
        setOccupiedGroups(data.occupied ?? []);
        if (data.ownGroup) {
          setClaimedGroup(data.ownGroup);
          setAnswers(current => current.teamGroup === data.ownGroup ? current :
            { ...current, teamGroup: data.ownGroup! });
        }
        setSessionNumber(remoteSession);
        setLevel(isClassroomLevel(data.level) ? data.level : "legacy");
      } catch { /* retain local work until the connection returns */ }
    };
    void checkSession();
    const timer = window.setInterval(checkSession, 5000);
    return () => {
      activeCheck = false;
      window.clearInterval(timer);
    };
  }, [loaded]);

  useEffect(() => {
    return () => {
      if (morseCancelRef.current) morseCancelRef.current();
      if (!audioRef.current) return;
      audioRef.current.timers.forEach((timer) => window.clearInterval(timer));
      audioRef.current.sources.forEach((source) => {
        try { source.stop(); } catch { /* already stopped */ }
      });
      void audioRef.current.context.close();
    };
  }, []);

  const update = (key: string, value: string) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    setMessage("");
  };

  const syncGroupProgress = async (nextCompleted: string[]) => {
    if (preview || !selectedGroup || sessionNumber === null) return;
    setSyncStatus("正在同步教師總覽…");
    try {
      const response = await fetch("/api/progress/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group: selectedGroup,
          teamName: answers.teamName ?? "",
          members: answers.members ?? "",
          completed: nextCompleted,
          sessionNumber,
          claimant: deviceClaimant(),
        }),
      });
      if (response.status === 409) {
        const data = await response.json();
        setSyncStatus(data.error ?? "無法同步本組進度");
        return;
      }
      if (!response.ok) throw new Error("sync failed");
      setSyncStatus("已同步至教師總覽");
    } catch {
      setSyncStatus("雲端同步失敗；本機印記仍已保存，請稍後再次檢核");
    }
  };

  const selectGroup = async (group: string) => {
    if (preview || !group || sessionNumber === null || claimInFlight.current) return;
    claimInFlight.current = true;
    setClaiming(true);
    setGroupNotice("");
    try {
      const response = await fetch("/api/progress/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, sessionNumber, claimant: deviceClaimant(), claimOnly: true }),
      });
      const data = await response.json();
      if (sessionRef.current !== sessionNumber) return;
      if (!response.ok) {
        setGroupNotice(data.error ?? "目前無法登記組別，請再試一次。");
        return;
      }
      const previous = answers.teamGroup;
      if (previous && previous !== group) setCompleted([]);
      setAnswers(current => ({ ...(previous && previous !== group ? {} : current), teamGroup: group }));
      setClaimedGroup(group);
      setMessage("");
    } catch {
      setGroupNotice("連線失敗，請再選一次組別。");
    } finally {
      claimInFlight.current = false;
      setClaiming(false);
    }
  };

  const matchedToolPairs = (answers.toolsMemory ?? "").split("|").filter(Boolean);
  const flipToolCard = (cardId: string, pair: string) => {
    if (toolCardsLocked || openToolCards.includes(cardId) || matchedToolPairs.includes(pair)) return;
    const next = [...openToolCards, cardId];
    setOpenToolCards(next);
    if (next.length < 2) return;
    const first = toolMemoryCards.find((card) => card.id === next[0]);
    const second = toolMemoryCards.find((card) => card.id === next[1]);
    const isMatch = Boolean(first && second && first.pair === second.pair);
    setToolCardsLocked(true);
    window.setTimeout(() => {
      if (isMatch && first) update("toolsMemory", [...matchedToolPairs, first.pair].sort().join("|"));
      setOpenToolCards([]);
      setToolCardsLocked(false);
    }, isMatch ? 450 : 900);
  };

  const missionPane = useRef<HTMLElement>(null);
  useEffect(() => {
    if (missionPane.current) missionPane.current.scrollTop = 0;
  }, [active]);

  const navigate = (id: string) => {
    setActive(id);
    window.location.hash = id;
    setMessage("");
    if (missionPane.current) missionPane.current.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const currentTask = tasks.find((task) => task.id === active);
  const progress = Math.round((completed.length / tasks.length) * 100);
  const selectedGroup = claimedGroup;
  const evidenceScope = `${sessionNumber}:${selectedGroup}`;
  const [receivedRov, setReceivedRov] = useState<{ scope: string; evidence: RovEvidence } | null>(null);
  const rovEvidence = preview ? (preview.photos || preview.station !== "rov" ? previewEvidence : null)
    : receivedRov?.scope === evidenceScope ? receivedRov.evidence : null;
  const caseZone = preview ? String(previewZone) : rovEvidence?.zone;
  const artifactCase = useMemo(() => artifactCaseFor(sessionNumber, selectedGroup, caseZone), [sessionNumber, selectedGroup, caseZone]);
  const shipHistory = artifactCase ? shipHistories[artifactCase.id] : null;
  const [evidenceError,setEvidenceError]=useState("");
  const [sandboxReceipt, setSandboxReceipt] = useState("");
  const [sandboxStatus, setSandboxStatus] = useState("");
  const [sandboxUploading, setSandboxUploading] = useState(false);
  const sandboxSaved = sandboxReceipt === evidenceScope;
  const sandboxUrl = `/api/rov-evidence/?${new URLSearchParams({ group: selectedGroup, session: String(sessionNumber), sandbox: "1" })}`;

  useEffect(() => {
    if (preview || !rovEvidence || !selectedGroup || !sessionNumber) return;
    const controller = new AbortController();
    fetch(sandboxUrl, { cache: "no-store", signal: controller.signal, headers: { "X-Group-Claimant": deviceClaimant() } })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted && data?.saved) setSandboxReceipt(evidenceScope); })
      .catch(() => {});
    return () => controller.abort();
  }, [preview, rovEvidence, selectedGroup, sessionNumber, sandboxUrl, evidenceScope]);

  async function uploadSandbox(file: File) {
    if (preview || sandboxUploading || !rovEvidence || !selectedGroup || !sessionNumber) return;
    setSandboxUploading(true);
    setSandboxStatus("正在處理並上傳照片…");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("此裝置無法處理照片。");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.76));
      if (!photo || photo.size > 500_000) throw new Error("照片太大，請換一張再試。");
      const response = await fetch(sandboxUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg", "X-Group-Claimant": deviceClaimant() }, body: photo });
      const data = await response.json();
      if (!response.ok || !data.saved) throw new Error(data.error || "上傳未完成，請重試。");
      setSandboxReceipt(evidenceScope);
      setSandboxStatus("");
    } catch (error) {
      setSandboxStatus(error instanceof Error ? error.message : "上傳失敗，請重試或改選 JPG 照片。");
    } finally {
      URL.revokeObjectURL(url);
      setSandboxUploading(false);
    }
  }

  useEffect(() => {
    if (preview || !selectedGroup || sessionNumber === null || rovEvidence) return;
    const stop = new AbortController();
    let pending = false;
    const receive = async () => {
      if(pending)return;
      pending=true;
      try {
        const query = new URLSearchParams({ group: selectedGroup, session: String(sessionNumber) });
        const response = await fetch(`/api/rov-evidence/?${query}`, { cache:"no-store", signal:stop.signal, headers:{"X-Group-Claimant":deviceClaimant()} });
        if (!response.ok) throw new Error("讀取失敗");
        const { evidence } = await response.json() as { evidence: RovEvidence | null };
        if(stop.signal.aborted)return;
        setEvidenceError("");
        if(evidence)setReceivedRov({scope:evidenceScope,evidence});
      } catch {
        if(!stop.signal.aborted)setEvidenceError("暫時無法同步照片，系統會自動重試。");
      } finally { pending=false; }
    };
    void receive();
    const timer = window.setInterval(receive,3000);
    return ()=>{stop.abort();window.clearInterval(timer);};
  }, [selectedGroup,sessionNumber,evidenceScope,rovEvidence]);

  useEffect(() => {
    if (preview || !loaded || !selectedGroup) return;
    const teamName = (answers.teamName ?? "").trim();
    const members = (answers.members ?? "").trim();
    if (!teamName && !members) return;

    const timer = window.setTimeout(() => {
      void syncGroupProgress(completed);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [answers.teamName, answers.members, selectedGroup, sessionNumber, loaded]);

  const selectedSequence = groupTaskSequences[selectedGroup] ?? [];
  const currentRouteTask = selectedSequence.find((taskId) => !completed.includes(taskId)) ?? "";
  const parallelTasks = currentRouteTask === "rov" ? selectedSequence.filter(taskId => taskId !== "rov" && taskId !== "artifact" && !completed.includes(taskId)) : [];
  const isTaskUnlocked = (taskId: string) =>
    Boolean(preview) || (Boolean(selectedGroup) && (taskId !== "artifact" || completed.includes("rov")) &&
    (completed.includes(taskId) || taskId === currentRouteTask || parallelTasks.includes(taskId)));
  const activeTaskLocked = Boolean(currentTask && !isTaskUnlocked(currentTask.id));
  const finalLocked = active === "final" && completed.length < tasks.length;
  const selectedRound = (groupRoundSchedules[selectedGroup]?.indexOf(currentRouteTask) ?? -1) + 1;
  const currentStation = currentRouteTask;
  const rovAllowed = Boolean(preview) || currentStation === "rov" || completed.includes("rov");
  const rovSelectedCells = (answers.rovSurveyCells ?? "").split("|").filter(Boolean);
  const rovSurvey = checkSurvey(rovEvidence?.zone ?? "", answers.rovSurveyArea ?? "", answers.rovShipName ?? "", rovSelectedCells, rovEvidence?.artifactCells ?? []);
  const orderedTabs = useMemo(() => {
    const sequence = groupTaskSequences[selectedGroup];
    if (!sequence) return tabs;
    const orderedTasks = sequence
      .map((id) => tasks.find((task) => task.id === id))
      .filter((task): task is (typeof tasks)[number] => Boolean(task));
    const recordTab = tabs.find((tab) => tab.id === "record");
    return [
      tabs[0],
      ...orderedTasks,
      ...(recordTab ? [recordTab] : []),
      tabs[tabs.length - 1],
    ];
  }, [selectedGroup]);
  const missionNumber = (taskId: string, fallback: string) => {
    const position = groupTaskSequences[selectedGroup]?.indexOf(taskId) ?? -1;
    return position >= 0 ? String(position + 1).padStart(2, "0") : fallback;
  };

  const nextStep = useMemo(() => {
    if (!currentTask || !selectedGroup) return null;
    const sequence = groupTaskSequences[selectedGroup] ?? [];
    const target = sequence.find(task => task !== currentTask.id && !completed.includes(task));
    if (!target) return { target: "final", label: "六關完成，前往最終檔案" };
    if (target === "rov" && parallelTasks.includes(currentTask.id)) return { target, label: "返回 ROV 查看照片與沙盒任務" };
    const targetName = tasks.find((task) => task.id === target)?.label ?? "下一關";
    return { target, label: `前往下一關：${targetName}` };
  }, [currentTask, selectedGroup, completed, parallelTasks]);

  const validation = useMemo<Record<string, { ok: boolean; hint: string }>>(
    () => ({
      image: {
        ok:
          answers.imageObjects === normalizeEvidence(imageEvidenceAnswers) &&
          answers.imageDivers === "2位" &&
          answers.imageLocation === "船體前方的測量方格內" &&
          answers.imageInference === "船上曾載有貨物與生活用品",
        hint: "至少有一項影像證據判讀不正確。請放大照片，或解鎖下一層提示再試一次。",
      },
      heritage: {
        ok:
          !!artifactCase && !!shipHistory && shipHistory.facts.every((fact, index) =>
            answers[`${artifactCase.answerKey}:history:${index}`] === fact),
        hint: "至少有一項重要訊息擷取錯誤。答案都藏在故事裡，請回到相對應的故事段落再讀一次。",
      },
      tools: {
        ok:
          answers.toolsMemory === toolMemoryAnswer &&
          answers.toolsScientist === "運用科學儀器進行水下探測與調查，協助找出目標物" &&
          answers.toolsDiver === "具備潛水證照並熟悉水下考古程序，協助監測與保護沉船" &&
          answers.toolsConservator === "協助出水遺物的保存與修復",
        hint: "先完成六組記憶翻卡，再依教材中的人員職責完成三題配對。",
      },
      rov: {
        ok:
          rovSurvey.recorded && rovSurvey.area && rovSurvey.ship && rovSurvey.cells &&
          answers.rovSafety === "保持距離、拍攝記錄、不碰撞遺物" &&
          ((level !== "middle" && level !== "high") || answers.rovEvidenceLink === evidenceLink) &&
          (level !== "high" || answers.rovEvidenceLimit === evidenceLimit),
        hint: "請再檢查安全操作，以及照片能支持哪些判斷。",
      },
      morse: {
        ok:
          answers.morseSos?.trim().toUpperCase() === "SOS" &&
          answers.morseSinking?.trim().toUpperCase() === "SINKING" &&
          answers.morseMeaning === "船隻正在下沉並發出求救",
        hint: "請對照摩斯密碼表：三短、三長、三短代表什麼？",
      },
      artifact: {
        ok:
          Boolean(artifactCase && answers[artifactCase.answerKey] === artifactCase.ship) &&
          answers.artifactAction === "原地拍照、記錄位置並通報主管機關" &&
          ((level !== "middle" && level !== "high") || answers.artifactContext === contextLink) &&
          (level !== "high" || answers.artifactLimit === nextEvidence),
        hint: "請對照照片與證物袋，確認保存方法，以及哪些判斷需要更多史料。",
      },
    }),
    [answers, rovEvidence, artifactCase, level],
  );

  const finishTask = () => {
    if (!currentTask) return;
    if (currentTask.id === "rov" && !rovAllowed) {
      setMessage("本輪不是你們小組的ROV時段，請依輪轉表前往指定任務。");
      return;
    }
    if (currentTask.id === "rov") {
      if (!rovSurvey.recorded) {
        setMessage("請先找關主老師。等老師送出一張船名照與兩張文物照後，這裡就會開放作答。");
        return;
      }
      if (!rovSurvey.area) {
        setMessage("請確認第 1 題填的是本組選擇的完整探索區域名稱。");
        return;
      }
      if (!rovSurvey.ship) {
        setMessage("第 2 題船名不符。開啟探照燈，沿船側辨認船殼上褪色的舊字。");
        return;
      }
      if (!rovSurvey.cells) {
        setMessage("第 3 題格位不符。請對照兩張文物照片，選出兩件文物的位置。");
        return;
      }
      if (!preview && !completed.includes("rov") && !sandboxSaved) {
        setMessage("請先完成第 4 題沙盒取物，並等照片顯示「已上傳」。");
        return;
      }
      if (answers.rovSafety !== "保持距離、拍攝記錄、不碰撞遺物") {
        setMessage("前三題正確！請再完成最後一題安全操作檢核。");
        return;
      }
    }
    const result = validation[currentTask.id];
    if (!result.ok) {
      setMessage(`還差一點：${result.hint}`);
      return;
    }
    const nextCompleted = completed.includes(currentTask.id) ? completed : [...completed, currentTask.id];
    setCompleted(nextCompleted);
    void syncGroupProgress(nextCompleted);
    playSuccessChime();
    setMessage(`任務完成！你們取得「${currentTask.fragment}」檔案碎片，請按下方按鈕前往下一關。`);
  };

  const goToNextStep = () => {
    if (!nextStep) return;
    navigate(nextStep.target);
  };

  const startGroupRoute = () => {
    if (!selectedGroup) {
      window.alert("請先在左側選擇小組色別。");
      return;
    }
    navigate(currentRouteTask || "final");
  };

  const downloadPage = (taskId: string) => {
    if (preview) return;
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 1100;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const gradient = ctx.createLinearGradient(0, 0, 1600, 1100);
    gradient.addColorStop(0, "#062b3d");
    gradient.addColorStop(1, "#0b6170");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1600, 1100);
    ctx.fillStyle = "rgba(255,255,255,.07)";
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath();
      ctx.arc(90 + ((i * 173) % 1450), 90 + ((i * 257) % 930), 12 + (i % 4) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#f7fbf4";
    ctx.roundRect(90, 80, 1420, 940, 34);
    ctx.fill();
    ctx.fillStyle = "#0b5262";
    ctx.font = "700 34px sans-serif";
    ctx.fillText("潛進海洋｜海底檔案解密行動", 145, 150);
    ctx.fillStyle = "#082f3d";
    ctx.font = "800 66px sans-serif";
    ctx.fillText(task.label, 145, 240);
    ctx.fillStyle = "#5b7077";
    ctx.font = "30px sans-serif";
    ctx.fillText(`組別：${answers.teamName || "未填"}　成員：${answers.members || "未填"}`, 145, 300);
    ctx.strokeStyle = "#d8e8e4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(145, 338);
    ctx.lineTo(1455, 338);
    ctx.stroke();

    const entries = Object.entries(answers)
      .filter(([key, value]) => key.toLowerCase().startsWith(taskId) && value.trim())
      .map(([, value]) => value);
    ctx.fillStyle = "#082f3d";
    ctx.font = "700 32px sans-serif";
    ctx.fillText("本頁任務紀錄", 145, 400);
    ctx.font = "29px sans-serif";
    let y = 455;
    entries.forEach((entry, index) => {
      y = drawWrappedText(ctx, `${index + 1}. ${entry}`, 160, y, 1200, 44);
      y += 20;
    });

    ctx.fillStyle = "#e5f2c7";
    ctx.roundRect(145, 800, 1310, 145, 24);
    ctx.fill();
    ctx.fillStyle = "#315a42";
    ctx.font = "700 28px sans-serif";
    ctx.fillText("任務完成｜收集到檔案碎片", 195, 854);
    ctx.fillStyle = "#173f35";
    ctx.font = "900 48px sans-serif";
    ctx.fillText(`「${task.fragment}」`, 195, 916);
    ctx.fillStyle = "#78908b";
    ctx.font = "24px sans-serif";
    ctx.fillText(new Date().toLocaleString("zh-TW"), 1180, 980);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${answers.teamName || "小組"}_${task.short}任務_檔案碎片.png`;
      link.click();
      URL.revokeObjectURL(link.href);
    }, "image/png");
  };

  const reset = () => {
    if (!window.confirm("確定清除這台裝置上的所有作答與碎片嗎？")) return;
    setAnswers({});
    setCompleted([]);
    setActive("briefing");
    window.location.hash = "briefing";
  };

  const Shell = preview ? "div" : "main";
  return (
    <Shell className={preview ? "student-game-preview" : "student-mission-shell"}>
      {!preview && !audioReady && musicOn ? (
        <div className="sound-gate" role="dialog" aria-modal="true" aria-label="啟動水底探險音樂">
          <div className="sound-gate-card">
            <span className="sound-rings"><i /></span>
            <p className="eyebrow">UNDERWATER AUDIO</p>
            <h2>準備潛入海底了嗎？</h2>
            <p>點一下啟動水流、氣泡與聲納組成的探險配樂。</p>
            <button className="primary" onClick={() => void startMusic()}>♫ 啟動水底探險</button>
            <button className="quiet-entry" onClick={() => { setMusicOn(false); setAudioReady(true); }}>無聲進入</button>
            <a className="teacher-entry" href="/teacher">教師專用頁面 →</a>
          </div>
        </div>
      ) : null}
      <header className="topbar">
        <div className="brand">
          <span className="sonar-mark"><i /></span>
          <div>
            <strong>潛進海洋</strong>
            <span>海底檔案解密行動</span>
          </div>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className={`sound-toggle ${musicOn ? "playing" : ""}`}
            onClick={() => void toggleMusic()}
            aria-label={musicOn ? "關閉水底探險音樂" : "開啟水底探險音樂"}
            aria-pressed={musicOn}
          >
            <span>{musicOn ? "♫" : "×"}</span>
            <b>{musicOn ? "音樂開啟" : "音樂關閉"}</b>
          </button>
          <div className="progress-wrap" aria-label={`任務進度 ${progress}%`}>
            <span>{completed.length} / {tasks.length} 枚碎片</span>
            <div className="progress-track"><i style={{ width: `${progress}%` }} /></div>
          </div>
        </div>
      </header>

      <nav className="tabs" aria-label="學習任務分頁">
        {orderedTabs.map((tab, index) => {
          const done = completed.includes(tab.id);
          const isMissionTab = tasks.some((task) => task.id === tab.id);
          const locked =
            (isMissionTab && !isTaskUnlocked(tab.id)) ||
            (tab.id === "record" && !selectedGroup) ||
            (tab.id === "final" && completed.length < tasks.length);
          return (
            <button
              key={tab.id}
              onClick={() => navigate(tab.id)}
              disabled={locked}
              title={locked ? "請先完成目前指定關卡" : undefined}
              className={`${active === tab.id ? "active" : ""} ${done ? "done" : ""} ${locked ? "locked" : ""}`}
            >
              <span className="tab-number">{done ? "✓" : locked ? "鎖" : index}</span>
              <span className="tab-wide">{tab.label}</span>
              <span className="tab-short">{tab.short}</span>
            </button>
          );
        })}
      </nav>

      <section className="page-shell">
        <aside className="mission-rail" aria-label="小組資料與紀錄" tabIndex={0}>
          <p className="eyebrow">調查隊資料　{sessionNumber ? `第 ${sessionNumber} 場${level === "legacy" ? "" : `｜${levels[level]}`}` : "連線中"}</p>
          {artifactCase && <p className="eyebrow">{artifactCase.code}｜本組調查案件</p>}
          <label className="field">
            <span>小組色別</span>
            <select value={selectedGroup} disabled={claiming || sessionNumber === null || Boolean(selectedGroup)} onChange={(e) => void selectGroup(e.target.value)}>
              <option value="">請選擇組別</option>
              {groupNames.map(group => {
                const taken = group !== selectedGroup && occupiedGroups.includes(group);
                return <option key={group} value={group} disabled={taken}>{group}{taken ? "（已登記）" : ""}</option>;
              })}
            </select>
          </label>
          <p role="status">{groupNotice || (claiming ? "正在登記組別…" : selectedGroup ? "本場次組別已鎖定；重新整理可繼續。" : "每個色組只限一隊登記。")}</p>
          <Field label="小組名稱" value={answers.teamName ?? ""} onChange={(v) => update("teamName", v)} placeholder="例如：藍鯨隊" />
          <Field label="三位成員" value={answers.members ?? ""} onChange={(v) => update("members", v)} placeholder="以頓號分隔姓名" />
          <div className={`rotation-now ${rovAllowed ? "rov-turn" : ""}`}>
            <small>本輪指定任務</small>
            <strong>{currentStation ? `第 ${selectedRound} 輪｜${stationNames[currentStation]}` : selectedGroup ? "六關已完成" : "請先選擇組別"}</strong>
            {rovAllowed ? <span>已到 ROV 關卡，請等教師通知再操作實體設備。</span> : null}
          </div>
          <button className="record-board-button" disabled={!selectedGroup} onClick={() => navigate("record")}>
            <span>自動紀錄</span>
            <strong>查看小組任務紀錄板</strong>
          </button>
          <div className="fragment-case">
            <p>檔案碎片盒</p>
            <div className="fragment-grid">
              {tasks.map((task) => (
                <button
                  key={task.id}
                  className={completed.includes(task.id) ? "found" : ""}
                  disabled={!isTaskUnlocked(task.id)}
                  onClick={() => navigate(task.id)}
                  title={completed.includes(task.id) ? task.fragment : isTaskUnlocked(task.id) ? "目前指定關卡" : "尚未解鎖"}
                >
                  <span>{completed.includes(task.id) ? task.icon : "?"}</span>
                  <small>{completed.includes(task.id) ? task.fragment : "待調查"}</small>
                </button>
              ))}
            </div>
          </div>
          <button className="text-button" onClick={reset}>清除本機進度</button>
        </aside>

        <article className="mission-card" aria-label="目前任務內容" tabIndex={0} ref={missionPane}>
          {activeTaskLocked ? (
            <div className="route-locked">
              <span>ROUTE LOCKED</span>
              <h1>這一關尚未開放</h1>
              <p>請依照{selectedGroup || "小組"}安排路線完成目前任務，過關後系統才會解鎖下一關。</p>
              {currentRouteTask ? (
                <button className="primary" onClick={() => navigate(currentRouteTask)}>
                  前往目前指定關卡：{tasks.find((task) => task.id === currentRouteTask)?.label}
                </button>
              ) : (
                <button className="primary" onClick={() => navigate("briefing")}>返回任務說明並選擇組別</button>
              )}
            </div>
          ) : null}
          {finalLocked ? (
            <div className="route-locked">
              <span>FINAL FILE LOCKED</span>
              <h1>最終檔案尚未開放</h1>
              <p>必須依序完成六個關卡並集齊所有碎片，才能進入最終任務。</p>
              {currentRouteTask ? <button className="primary" onClick={() => navigate(currentRouteTask)}>返回目前指定關卡</button> : null}
            </div>
          ) : null}
          {active === "classroom" && (
            <ClassroomGuide missionLink={<button className="primary" type="button" onClick={() => navigate("briefing")}>開啟任務簡報與分組輪轉表</button>} />
          )}
          {active === "briefing" && (
            <>
              <div className="hero">
                <img src="/underwater-heritage.png" alt="ROV與水下考古人員調查沉船遺址" />
                <div className="hero-overlay">
                  <span className="kicker">最多 6 組調查隊 · 每組 6 項任務</span>
                  <h1>沉沒的時間膠囊<br />等待你們解密</h1>
                  <p>先練習影像、考古工具與電報判讀，再用本組的 ROV 照片及文物線索，完成同一艘沉船的調查檔案。</p>
                </div>
              </div>
              <div className="brief-grid">
                <section>
                  <p className="eyebrow">任務目標</p>
                  <h2>你們不是尋寶者，<br />而是遺址調查員。</h2>
                  <p>每完成一關並通過檢核，就能取得一枚檔案碎片。每輪最多一組操作 ROV；各組在 ROV 過關後才進入文物鑑識與保存。</p>
                </section>
                <ol className="steps">
                  <li><b>01</b><span><strong>填寫調查隊資料</strong>輸入小組與三位成員姓名。</span></li>
                  <li><b>02</b><span><strong>依序完成六頁任務</strong>答錯可以查看提示後再挑戰。</span></li>
                  <li><b>03</b><span><strong>過關自動蓋章</strong>答對後，完成印記會立即出現在小組紀錄板。</span></li>
                  <li><b>04</b><span><strong>集齊六枚印記</strong>不必逐頁下載或上傳，即可開啟沉船結案。</span></li>
                </ol>
              </div>
              <section className="demo-showcase" aria-labelledby="demo-title">
                <div className="demo-showcase-head">
                  <div>
                    <p className="eyebrow">WEB DEMO 展示區</p>
                    <h2 id="demo-title">三分鐘看懂整套解密課程</h2>
                    <p>展示模式只介紹網站亮點，不會改變任何小組的答案、場次或過關紀錄。</p>
                  </div>
                  <span className="demo-badge">LIVE LEARNING DEMO</span>
                </div>
                <div className="demo-cards">
                  <article className="demo-card demo-missions">
                    <span>01</span><h3>六關循序解密</h3>
                    <p>影像偵察、沉船故事、考古工具、ROV、摩斯電報與文物鑑識。</p>
                    <div className="demo-task-dots" aria-label="六項學習任務">
                      {tasks.map((task) => <i key={task.id} title={task.label}>{task.icon}</i>)}
                    </div>
                  </article>
                  <article className="demo-card demo-rov">
                    <span>02</span><h3>一次一組操作 ROV</h3>
                    <p>六組依固定路線輪轉；到 ROV 站先找關主，再選海域、讀船名並記錄探方。</p>
                    <img src="/underwater-exploration.png" alt="ROV沉船定位任務地圖縮圖" />
                  </article>
                  <article className="demo-card demo-live">
                    <span>03</span><h3>教師即時掌握進度</h3>
                    <p>另一台電腦可查看六組隊名、成員、目前關卡與完成數，並開啟新活動場次。</p>
                    <a href="/teacher">開啟教師專用頁面</a>
                  </article>
                  <article className="demo-card demo-certificate">
                    <span>04</span><h3>完成後下載證書</h3>
                    <p>六關與最終考驗全數通過後，能下載個人 PDF、PNG 或一鍵取得全組證書。</p>
                    <div className="demo-cert-paper"><b>考驗合格證書</b><small>CERTIFICATE OF COMPLETION</small></div>
                  </article>
                </div>
              </section>
              <div className="rotation-table-wrap">
                <p className="eyebrow">六組七輪｜每組六關</p>
                <h2>一次只有一組進行ROV</h2>
                <div className="rotation-table" role="table" aria-label="六組任務輪轉表">
                  <div className="table-head">組別</div>{roundNumbers.map(round => <div className="table-head" key={round}>第 {round} 輪</div>)}
                  {Object.entries(groupRoundSchedules).map(([group, stations]) => (
                    <div className="table-row" key={group}>
                      <b>{group}</b>
                      {stations.map((station, index) => <span key={`${group}-${index}`} className={station === "rov" ? "rov-cell" : station === "review" ? "review-cell" : ""}>{stationNames[station]}</span>)}
                    </div>
                  ))}
                </div>
                <p className="rotation-note">每組過六關，另有一輪整理紀錄，不計入闖關。完成 ROV 後，等教師換站口令，再帶兩格文物照片去文物鑑識與保存站。</p>
              </div>
              <button className="primary large" onClick={startGroupRoute}>
                {selectedGroup ? currentRouteTask ? `前往第 ${selectedRound} 輪任務：${stationNames[currentRouteTask]}` : "前往最終檔案" : "選擇組別後開始任務"} <span>→</span>
              </button>
            </>
          )}

          {active === "image" && !activeTaskLocked && (
            <TaskLayout number={missionNumber("image", "01")} title="水下影像偵察" subtitle="破解影像代號 A-01，找出藏在遺址裡的六項證據">
              <div className="decoder-intro">
                <div><span>共通訓練</span><b>影像檔案 A-01</b></div>
                <p>這張影像用來練習觀察，不是本組案件的遺址照片。</p>
                <p>調查船只傳回一張水下影像。請放大觀察、排除干擾選項，完成四道證據鎖。</p>
              </div>
              <div className={`evidence-viewer ${imageZoom ? "zoomed" : ""}`}>
                <div className="scan-line" />
                <img src="/underwater-heritage.png" alt="ROV與兩名潛水員記錄沉船、陶瓷、玻璃瓶與硬幣" />
                <div className="viewer-label">CAM A-01　REC ●</div>
              </div>
              <div className="viewer-tools">
                <button type="button" onClick={() => setImageZoom((current) => !current)}>{imageZoom ? "縮小完整影像" : "⌕ 放大搜尋細節"}</button>
                <span>放大後可左右、上下拖動查看</span>
              </div>

              <section className="hint-console">
                <div>
                  <p className="eyebrow">解密提示台</p>
                  <h3>需要線索時，逐層解鎖</h3>
                </div>
                <div className="hint-buttons">
                  {[1, 2, 3].map((level) => (
                    <button key={level} type="button" className={imageHints >= level ? "unlocked" : ""} onClick={() => setImageHints((current) => Math.max(current, level))}>
                      {imageHints >= level ? `提示 ${level} 已解鎖` : `解鎖提示 ${level}`}
                    </button>
                  ))}
                </div>
                <div className="hint-messages">
                  {imageHints === 0 ? <p>提示尚未開啟。先靠小組觀察挑戰看看！</p> : null}
                  {imageHints >= 1 ? <p><b>提示01｜搜索範圍：</b>先找會移動或正在工作的人員與機器，再找固定在海床上的船體。</p> : null}
                  {imageHints >= 2 ? <p><b>提示02｜遺物群：</b>把目光移到畫面下半部的測量方格，留意容器與圓形金屬物。</p> : null}
                  {imageHints >= 3 ? <p><b>提示03｜排除法：</b>圖中沒有寶箱、皇冠或金條；考古證據通常比想像中的「寶藏」更日常。</p> : null}
                </div>
              </section>

              <div className="evidence-lock">
                <span>證據鎖 01</span>
                <h3>從九個選項中，選出影像裡確實存在的六項證據</h3>
                <p>多選或少選都無法通過檢核。</p>
                <div className="evidence-count-badge">
                  已選取 <b>{(answers.imageObjects ? answers.imageObjects.split("|").filter(Boolean).length : 0)}</b> / 6 項證據
                  {(answers.imageObjects ? answers.imageObjects.split("|").filter(Boolean).length : 0) === 6 ? "（已選滿 6 項，請完成下方題目後進行檢核）" : "（需選滿 6 項影像中真實存在的證據）"}
                </div>
              </div>
              <EvidenceSelect
                value={answers.imageObjects ?? ""}
                options={[...imageEvidenceAnswers, "裝滿黃金的寶箱", "王室皇冠", "現代汽車"]}
                onChange={(v) => update("imageObjects", v)}
              />

              <Question title="證據鎖 02｜影像中有幾位正在記錄遺址的潛水員？">
                <Choice value={answers.imageDivers ?? ""} answer="2位" options={["1位", "2位", "3位", "4位"]} onChange={(v) => update("imageDivers", v)} />
              </Question>
              <Question title="證據鎖 03｜陶瓷、玻璃瓶與硬幣主要集中在哪裡？">
                <Choice value={answers.imageLocation ?? ""} answer="船體前方的測量方格內" options={["ROV上方的海面", "船體前方的測量方格內", "沉船後方的遠處珊瑚", "潛水員的裝備袋裡"]} onChange={(v) => update("imageLocation", v)} />
              </Question>
              <Question title="證據鎖 04｜哪一項推論最能由影像中的證據支持？">
                <Choice value={answers.imageInference ?? ""} answer="船上曾載有貨物與生活用品" options={["船上曾載有貨物與生活用品", "船長一定是一位國王", "沉船裡藏有魔法寶物", "船員當時都在慶祝"]} onChange={(v) => update("imageInference", v)} />
              </Question>
            </TaskLayout>
          )}

          {active === "heritage" && !activeTaskLocked && (
            <TaskLayout number={missionNumber("heritage", "02")} title="沉沒的時間膠囊" subtitle="閱讀本組 ROV 案件的真實沉船故事">
              {artifactCase && shipHistory ? <>
                <div className="story-file"><article>
                  <p className="story-lead">{artifactCase.code}｜{artifactCase.ship}</p>
                  <p>{shipHistory.story}</p>
                  <p>地點以公開史料的實際遺址為準；ROV 模擬地形與探方是教學設計。</p>
                  <p>資料來源：<a href={shipHistory.source} target="_blank" rel="noreferrer">文化部文化資產局｜{artifactCase.ship}調查資料</a></p>
                </article></div>
                <div className="reading-mission">
                  <span>訊息擷取任務</span>
                  <h3>依本組故事解除五道檔案鎖</h3>
                  <p>若資料只提供推定年代，就不要把它寫成確切年份。</p>
                </div>
                {historyQuestions.map((question, index) => {
                  const key = `${artifactCase.answerKey}:history:${index}`;
                  const options = [shipHistory.facts[index], ...Object.values(shipHistories)
                    .filter(history => history !== shipHistory).slice(0, 3).map(history => history.facts[index])];
                  const offset = (artifactCase.zone + index) % options.length;
                  return <Question title={`檔案鎖 0${index + 1}｜${question}`} key={key}>
                    <Choice value={answers[key] ?? ""} options={[...options.slice(offset), ...options.slice(0, offset)]} onChange={v => update(key, v)} />
                  </Question>;
                })}
              </> : <p>請先選擇小組，等候本組案卷載入。</p>}
            </TaskLayout>
          )}

          {active === "tools" && !activeTaskLocked && (
            <TaskLayout number={missionNumber("tools", "03")} title="水下考古工具箱" subtitle="翻開記憶卡，找出工具、角色與任務的正確連結">
              <div className="tool-mission-intro">
                <span>TOOLBOX MEMORY LOCK</span>
                <h2>第一階段｜記憶翻卡</h2>
                <p>每次翻開兩張卡。請把「工具或人員名稱」與教材中相對應的「功能或任務」配成一組。</p>
                <b>已找到 {matchedToolPairs.length}／6 組</b>
              </div>
              <div className="memory-grid" aria-label="水下考古記憶翻卡">
                {shuffledToolCards.map((card, index) => {
                  const isOpen = openToolCards.includes(card.id) || matchedToolPairs.includes(card.pair);
                  const isMatched = matchedToolPairs.includes(card.pair);
                  return (
                    <button
                      type="button"
                      key={card.id}
                      className={`memory-card ${isOpen ? "open" : ""} ${isMatched ? "matched" : ""}`}
                      onClick={() => flipToolCard(card.id, card.pair)}
                      aria-label={isOpen ? card.text : `第 ${index + 1} 張未翻開的卡片`}
                      aria-pressed={isOpen}
                    >
                      <span className="memory-card-inner">
                        <span className="memory-card-front"><i>ARCHIVE</i><b>{String(index + 1).padStart(2, "0")}</b></span>
                        <span className="memory-card-back">
                          <i>{card.kind}</i>
                          {card.image ? <img src={card.image} alt="" /> : <b>{card.symbol}</b>}
                          <strong>{card.text}</strong>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className={`memory-status ${matchedToolPairs.length === 6 ? "complete" : ""}`}>
                {matchedToolPairs.length === 6 ? "記憶鎖已解除！請完成第二階段的人員任務配對。" : "提示：名稱卡與用途卡的角標類型不同，先記住它們的位置。"}
              </div>
              <div style={{ textAlign: "center", margin: "10px 0 16px" }}>
                <button
                  type="button"
                  className="reshuffle-button"
                  onClick={() => {
                    setShuffledToolCards((cards) => {
                      const shuffled = [...cards];
                      for (let i = shuffled.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1));
                        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
                      }
                      return shuffled;
                    });
                    setOpenToolCards([]);
                  }}
                >
                  🔄 重新洗牌卡片
                </button>
              </div>
              <div className="matching-header">
                <span>PERSONNEL MATCHING LOCK</span>
                <h2>第二階段｜人員任務配對</h2>
                <p>從「水下考古人員」教材找出最符合每位人員的工作內容。</p>
              </div>
              <Question title="海洋科學人員 ↔ 哪一項任務？">
                <Choice value={answers.toolsScientist ?? ""} answer="運用科學儀器進行水下探測與調查，協助找出目標物" options={["運用科學儀器進行水下探測與調查，協助找出目標物", "具備考古知識與經驗，擔任團隊小隊長", "協助出水遺物的保存與修復"]} onChange={(v) => update("toolsScientist", v)} />
              </Question>
              <Question title="潛水人員 ↔ 哪一項任務？">
                <Choice value={answers.toolsDiver ?? ""} answer="具備潛水證照並熟悉水下考古程序，協助監測與保護沉船" options={["只負責在岸上操控聲納設備", "具備潛水證照並熟悉水下考古程序，協助監測與保護沉船", "判定出水文物的市場價格"]} onChange={(v) => update("toolsDiver", v)} />
              </Question>
              <Question title="保存維護人員 ↔ 哪一項任務？">
                <Choice value={answers.toolsConservator ?? ""} answer="協助出水遺物的保存與修復" options={["協助出水遺物的保存與修復", "駕駛工作母船並公開遺址座標", "使用磁力探測儀決定文物年代"]} onChange={(v) => update("toolsConservator", v)} />
              </Question>
            </TaskLayout>
          )}

          {active === "rov" && !activeTaskLocked && !rovAllowed && !completed.includes("rov") && (
            <div className="rov-locked">
              <img className="rov-map" src="/underwater-exploration.png" alt="水下探索沉船任務地圖" />
              <div>
                <p className="eyebrow">ROV航道管制</p>
                <h1>本輪尚未輪到你們</h1>
                <p>{selectedGroup && selectedRound ? `${selectedGroup}第${selectedRound}輪的指定任務是「${stationNames[currentStation]}」。` : "請先在左側選擇小組色別。"}</p>
                <p>為避免池邊擁擠，每一輪只開放一組三位學生操作ROV。</p>
                {currentStation ? <button className="primary" onClick={() => navigate(currentStation)}>前往本輪指定任務</button> : null}
              </div>
            </div>
          )}

          {active === "rov" && !activeTaskLocked && (rovAllowed || completed.includes("rov")) && (
            <TaskLayout number={missionNumber("rov", "04")} title="ROV海底定位" subtitle="操控 ROV 探索海域並記錄探方">
              <p className="rov-station-notice"><strong>請到 ROV 關主處依序排隊。</strong> 輪到本組時，再用老師的電腦操作 ROV。老師送出照片後，請把操作台讓給下一組，回平板作答或到沙盒區請老師指導取物。</p>
              {parallelTasks.length > 0 && <div className="rov-station-notice">
                <strong>等操作台或沙盒空出時，可以先做：</strong>
                {parallelTasks.map(id => <button type="button" className="secondary" key={id} onClick={() => navigate(id)}>{stationNames[id]}</button>)}
                <p>做完再回到 ROV；文物鑑識仍須在 ROV 通關後進行。</p>
              </div>}
              <div className="role-strip"><span>操作員</span><i>→</i><span>影像觀測員</span><i>→</i><span>安全紀錄員</span></div>
              <p role="status">{rovEvidence ? "已收到關主送出的三張照片，可以作答。" : evidenceError || "等待關主老師送出照片…"}</p>
              {!rovEvidence && <RovStudentControls />}
              {rovEvidence && <>
              <RovEvidencePhotos evidence={rovEvidence} demo={Boolean(preview)} />
              <div id="rov-identification">
                <p>{rovSurvey.recorded ? "船名與兩張文物照片已確認。請依你們的調查紀錄作答。" : "請關主核對一張船名照與兩張文物照。系統不會代填答案。"}</p>
                {level === "elementary" && artifactCase ? <>
                  <p>先找船身照片的字，再看兩張文物照上的格號。用選擇題記下你們找到的線索。</p>
                  <Question title="第 1 題｜在哪個海域探索？"><Choice value={answers.rovSurveyArea ?? ""} options={[artifactCase.area, ...surveys.filter(item => item.area !== artifactCase.area).slice(0,2).map(item=>item.area)].sort()} onChange={v=>update("rovSurveyArea",v)} /></Question>
                  <Question title="第 2 題｜船身上是哪個名字？"><Choice value={answers.rovShipName ?? ""} options={artifactCase.options} onChange={v=>update("rovShipName",v)} /></Question>
                </> : <>
                  <Field label="第 1 題｜你們選擇的探索區域名稱是什麼？" value={answers.rovSurveyArea ?? ""} onChange={(v) => update("rovSurveyArea", v)} placeholder="填寫你們在區域選單看到的完整名稱" />
                  <Field label="第 2 題｜船身上的辨識字樣是什麼？" value={answers.rovShipName ?? ""} onChange={(v) => update("rovShipName", v)} placeholder="填寫照片中看到的船名或沉船遺址名稱" />
                </>}
                <Question title="第 3 題｜兩件文物分別在哪一格？">
                  <p>對照兩張文物照片：北排在上、西在左。請選兩格，不分順序，再點一次可取消。</p>
                  <figure className="rov-answer-grid">
                    <figcaption>↑ 北 N</figcaption>
                    <div role="group" aria-label="六格探方：北排 A1 到 A3，南排 B1 到 B3">
                      {surveyCells.map(cell => {
                        const chosen = rovSelectedCells.includes(cell);
                        return <button type="button" key={cell} aria-pressed={chosen} disabled={!chosen&&rovSelectedCells.length>=2}
                          onClick={() => update("rovSurveyCells", (chosen ? rovSelectedCells.filter(item=>item!==cell) : [...rovSelectedCells,cell]).join("|"))}>{cell}</button>;
                      })}
                    </div>
                    <p aria-live="polite">已選 {rovSelectedCells.length}／2 格</p>
                  </figure>
                </Question>
              </div>
              <Question title="第 4 題｜到實體沙盒取物，拍照上傳">
                <ol>
                  <li>找沙盒關主老師，把沙盒的 N 對齊照片的北向，指出你們在 ROV 找到的兩個探方格號。</li>
                  <li>請老師確認器材與介質並示範。依格號用模擬吸泥器輕清鬆散表層；吸嘴不碰文物，不吸水、濕砂或石粒。文物露出就停，先在原位記錄，再由老師指導取出模型。器材不適用時改用軟刷和小匙。</li>
                  <li>把兩件模型與各自格號標籤拍進同一張照片。只拍文物和標籤，不拍人臉或姓名。</li>
                </ol>
                <label>拍照或選擇沙盒文物照片{" "}<input type="file" accept="image/*" disabled={Boolean(preview) || sandboxUploading} onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void uploadSandbox(file);
                }} /></label>
                <p role="status">{sandboxStatus || (sandboxSaved ? "已上傳：本組沙盒文物照片已保存。" : preview ? "教師預覽不會上傳照片。" : "尚未上傳。")}</p>
              </Question>
              <Question title="靠近遺址時，正確的操作方式是？">
                <Choice value={answers.rovSafety ?? ""} answer="保持距離、拍攝記錄、不碰撞遺物" options={["快速撞開泥沙找線索", "保持距離、拍攝記錄、不碰撞遺物", "用纜線勾起文物"]} onChange={(v) => update("rovSafety", v)} />
              </Question>
              {(level === "middle" || level === "high") && <Question title="哪一種做法能把三張照片用在正確的判斷上？">
                <Choice value={answers.rovEvidenceLink ?? ""} options={["只看文物顏色就能辨識船名", evidenceLink, "船名照可以取代兩張文物定位照"]} onChange={v=>update("rovEvidenceLink",v)} />
              </Question>}
              {level === "high" && <Question title="這批照片的證據界線是什麼？">
                <Choice value={answers.rovEvidenceLimit ?? ""} options={["看見船名就能證明它為何沉沒", evidenceLimit, "照片上的格位就是現實遺址的精確座標"]} onChange={v=>update("rovEvidenceLimit",v)} />
              </Question>}
              </>}
            </TaskLayout>
          )}

          {active === "morse" && !activeTaskLocked && (
            <TaskLayout number={missionNumber("morse", "05")} title="大清電報局解密" subtitle="共通訓練｜練習讀懂求救電報，不作為本組沉船的身分證據">
              <figure className="morse-reference">
                <figcaption>
                  <span>DECODER REFERENCE</span>
                  <strong>A–Z 摩斯密碼參考表</strong>
                  <p>圓點代表短訊號「·」，長線代表長訊號「—」。請逐字對照下方截獲電報。</p>
                </figcaption>
                <img src="/morse-code-reference.png" alt="英文字母A到Z的摩斯密碼點線對照表" />
              </figure>
              <div className="morse-tape">
                <span>INTERCEPTED MESSAGE</span>
                <b>... --- ...</b>
                <b>... .. -. -.- .. -. --.</b>
              </div>
              <div className="morse-audio-controls">
                <button
                  type="button"
                  className={`morse-play-btn ${morsePlaying ? "playing" : ""}`}
                  onClick={toggleMorseAudio}
                >
                  <span>{morsePlaying ? "■ 停止播放電報音" : "🔊 播放電報聲音"}</span>
                </button>
                {morsePlaying ? (
                  <div className="morse-visualizer" aria-label="摩斯音訊播放中">
                    <i /><i /><i /><i /><i />
                  </div>
                ) : null}
              </div>
              <div className="two-columns">
                <div>
                  <Field
                    label="... --- ... 解碼"
                    value={answers.morseSos ?? ""}
                    onChange={(v) => update("morseSos", v.toUpperCase().trim())}
                    placeholder="3個英文字母"
                  />
                  {answers.morseSos?.trim().toUpperCase() === "SOS" ? (
                    <span className="input-correct-tag">✓ 正確！SOS 代表求救信號</span>
                  ) : null}
                </div>
                <div>
                  <Field
                    label="... .. -. -.- .. -. --. 解碼"
                    value={answers.morseSinking ?? ""}
                    onChange={(v) => update("morseSinking", v.toUpperCase().trim())}
                    placeholder="7個英文字母"
                  />
                  {answers.morseSinking?.trim().toUpperCase() === "SINKING" ? (
                    <span className="input-correct-tag">✓ 正確！SINKING 代表船隻正在下沉</span>
                  ) : null}
                </div>
              </div>
              <Question title="整段訊息表示什麼狀況？">
                <Choice value={answers.morseMeaning ?? ""} answer="船隻正在下沉並發出求救" options={["船隻正在下沉並發出求救", "船隻已平安抵達港口", "船員發現一座新島嶼"]} onChange={(v) => update("morseMeaning", v)} />
              </Question>
            </TaskLayout>
          )}

          {active === "artifact" && !activeTaskLocked && (
            <TaskLayout number={missionNumber("artifact", "06")} title="文物鑑識與保存" subtitle="文物的價值來自它與遺址的關係" image="/artifact-board.png">
              <p className="rov-station-notice">沙盒取物已移到 ROV 關卡。請運用上一關的格位與取物紀錄做鑑識，不必再排一次沙盒。</p>
              <RovEvidencePhotos evidence={rovEvidence} demo={Boolean(preview)} />
              <SandBoxGuide />
              <div className="evidence-card">
                <span>{artifactCase?.code ?? "本組"}｜未知沉船證物袋</span>
                <p>{artifactCase?.clues.join("　／　") ?? "正在確認本組題目…"}</p>
                <p>{level === "elementary" ? "先對齊北箭頭，再用文物照找到兩個格子。從證物袋挑你認得的線索，和老師給的船卡比一比。" : "這是本組 ROV 案件的證物袋。沙盒實作完成後，翻查老師提供的《沈船資料》，找出至少兩項吻合的線索。"}</p>
              </div>
              <Question title="這組證物最可能來自哪艘沉船？">
                {artifactCase && <Choice value={answers[artifactCase.answerKey] ?? ""} options={artifactCase.options} onChange={(v) => update(artifactCase.answerKey, v)} />}
              </Question>
              <Question title="發現疑似水下文物時，應採取什麼行動？">
                <Choice value={answers.artifactAction ?? ""} options={["帶回家保存", "公開精確座標邀請大家參觀", "原地拍照、記錄位置並通報主管機關"]} onChange={(v) => update("artifactAction", v)} />
              </Question>
              {(level === "middle" || level === "high") && <Question title="為什麼應先記錄格位與朝向，再依老師指示復原？">
                <Choice value={answers.artifactContext ?? ""} options={["只要認出材質就不必記位置","移走文物才能保留原本的位置",contextLink]} onChange={v=>update("artifactContext",v)} />
              </Question>}
              {level === "high" && <Question title="外觀相似的文物可能出現在不同船上，要用什麼資料交叉驗證？">
                <Choice value={answers.artifactLimit ?? ""} options={[nextEvidence,"只看外觀最像的一張照片","只依票數最多的猜測"]} onChange={v=>update("artifactLimit",v)} />
              </Question>}
            </TaskLayout>
          )}

          {currentTask && !activeTaskLocked && !(currentTask.id === "rov" && !rovAllowed && !completed.includes("rov")) && (
            <div className="task-footer">
              <div className={`feedback ${message.includes("完成") ? "success" : ""}`}>{message || "完成所有題目後，進行任務檢核。"}</div>
              {syncStatus ? <div className="cloud-sync-status">{syncStatus}</div> : null}
              <div className="task-actions">
                <button className="secondary" onClick={finishTask}>{completed.includes(currentTask.id) ? "再次檢核" : "檢核並取得碎片"}</button>
                <button className="primary" onClick={() => navigate("record")}>查看自動紀錄板</button>
              </div>
              {!preview && <details className="optional-submit">
                <summary>教師要求時才使用：下載或上傳成果</summary>
                <div>
                  <button className="secondary" disabled={!completed.includes(currentTask.id)} onClick={() => downloadPage(currentTask.id)}>下載本頁成果 PNG</button>
                  <a
                    className="padlet-link"
                    href={
                      currentTask.id === "image"
                        ? "https://padlet.com/klpt/breakout-room/6RDZ2ybnGOW7qyej-kr73X52OkPOavM89"
                        : currentTask.id === "heritage"
                          ? "https://padlet.com/klpt/breakout-room/nEw64Ow9y9E54aPB-kr73X52OkPOavM89"
                          : currentTask.id === "tools"
                            ? "https://padlet.com/klpt/breakout-room/65XOvBYaEaxVqGBQ-kr73X52OkPOavM89"
                            : currentTask.id === "artifact"
                              ? "https://padlet.com/klpt/breakout-room/xPdL4gElDldkqpwK-kr73X52OkPOavM89"
                              : currentTask.id === "morse"
                                ? "https://padlet.com/klpt/breakout-room/d6AO26JjQmdV2ojL-kr73X52OkPOavM89"
                                : currentTask.id === "rov"
                                  ? "https://padlet.com/klpt/breakout-room/JZaQvQDV3OOjqnYK-kr73X52OkPOavM89"
                                  : "https://padlet.com/"
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    前往本關Padlet ↗
                  </a>
                </div>
              </details>}
              {completed.includes(currentTask.id) ? (
                <div className="next-mission-panel">
                  <div>
                    <span>ROUTE UNLOCKED</span>
                    <strong>碎片已取得，下一條航線已開放</strong>
                  </div>
                  {nextStep ? (
                    <button className="next-mission" type="button" onClick={goToNextStep}>
                      {nextStep.label}<b>→</b>
                    </button>
                  ) : (
                    <p>請先選擇小組色別，系統才能指引下一關。</p>
                  )}
                </div>
              ) : null}
            </div>
          )}

          {active === "record" && (
            <>
            <RecordBoard
              group={selectedGroup}
              teamName={answers.teamName ?? ""}
              members={answers.members ?? ""}
              completed={completed}
              navigate={navigate}
            />
            <div className="task-content"><RovEvidencePhotos evidence={rovEvidence} demo={Boolean(preview)} /></div>
            </>
          )}

          {active === "final" && !finalLocked && (
            <FinalPage completed={completed} answers={answers} update={update} downloadPage={downloadPage} navigate={navigate} sessionNumber={sessionNumber} investigation={artifactCase} rovEvidence={rovEvidence} deviceClaimant={deviceClaimant} level={level} preview={preview} />
          )}
        </article>
      </section>
    </Shell>
  );
}

function RecordBoard({
  group,
  teamName,
  members,
  completed,
  navigate,
}: {
  group: string;
  teamName: string;
  members: string;
  completed: string[];
  navigate: (id: string) => void;
}) {
  const sequence = groupTaskSequences[group] ?? [];
  const currentTaskId = sequence.find((taskId) => !completed.includes(taskId)) ?? "";
  const completedCount = sequence.filter((taskId) => completed.includes(taskId)).length;

  return (
    <div className="record-board">
      <header>
        <div>
          <span>TEAM MISSION RECORD</span>
          <h1>小組任務紀錄板</h1>
          <p>{group}　{teamName || "尚未填寫小組名稱"}　{members ? `｜${members}` : ""}</p>
        </div>
        <strong>{completedCount}<small>／6 完成</small></strong>
      </header>
      <div className="record-progress"><i style={{ width: `${Math.round((completedCount / 6) * 100)}%` }} /></div>
      <p className="record-note">每次通過任務檢核，系統會自動在這裡蓋章，不需要下載或上傳學習單。</p>
      <div className="record-stamps">
        {sequence.map((taskId, index) => {
          const task = tasks.find((item) => item.id === taskId);
          if (!task) return null;
          const done = completed.includes(taskId);
          const current = taskId === currentTaskId;
          return (
            <button
              type="button"
              key={taskId}
              className={`${done ? "done" : ""} ${current ? "current" : ""}`}
              disabled={!done && !current}
              onClick={() => navigate(taskId)}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              <b>{task.label}</b>
              <i>{done ? "✓ 已完成" : current ? "→ 進行中" : "鎖 尚未開放"}</i>
              {done ? <em>任務通過</em> : null}
            </button>
          );
        })}
      </div>
      <div className="record-next">
        {currentTaskId ? (
          <button className="primary" onClick={() => navigate(currentTaskId)}>
            前往目前任務：{tasks.find((task) => task.id === currentTaskId)?.label}
          </button>
        ) : (
          <button className="primary" onClick={() => navigate("final")}>六關完成，開啟最終檔案</button>
        )}
      </div>
      {completedCount === 6 ? (
        <div className="record-cert-banner">
          <span>🏆 全數考驗已通過</span>
          <strong>六枚深海檔案碎片已全部歸檔！</strong>
          <p>調查隊成員已具備水下文化資產守護資格，請前往最終檔案完成結案並領取合格證書。</p>
          <button className="primary" onClick={() => navigate("final")}>前往領取 榮譽調查員合格證書 →</button>
        </div>
      ) : null}
    </div>
  );
}

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="question"><h3>{title}</h3>{children}</section>;
}

function TaskLayout({
  number,
  title,
  subtitle,
  image,
  children,
}: {
  number: string;
  title: string;
  subtitle: string;
  image?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="task-heading">
        <span>{number}</span>
        <div><p className="eyebrow">學習任務</p><h1>{title}</h1><p>{subtitle}</p></div>
      </div>
      {image ? <img className={`task-image ${image === "/underwater-exploration.png" ? "task-image-portrait" : ""}`} src={image} alt="" /> : null}
      <div className="task-content">{children}</div>
    </>
  );
}

function FinalPage({
  completed,
  answers,
  update,
  downloadPage,
  navigate,
  sessionNumber,
  investigation,
  rovEvidence,
  deviceClaimant,
  level,
  preview,
}: {
  completed: string[];
  answers: Answers;
  update: (key: string, value: string) => void;
  downloadPage: (id: string) => void;
  navigate: (id: string) => void;
  sessionNumber?: number | null;
  investigation: ReturnType<typeof artifactCaseFor>;
  rovEvidence: RovEvidence | null;
  deviceClaimant: () => string;
  level: LearningLevel;
  preview?: StudentPreview;
}) {
  const allDone = completed.length === tasks.length;
  const [finalFeedback, setFinalFeedback] = useState("");
  const [showCheckIn, setShowCheckIn] = useState(preview?.finalView === "selfie");
  const pledge = answers.finalPledge?.trim() ?? "";
  const evidenceText = answers.finalEvidence?.trim() ?? "";
  const verdict = !allDone ? "請先完成六關。" :
    !investigation ? "案件尚未載入，請稍候。" :
    answers.finalShip !== investigation.ship ? "船名不符，請再對照本組照片和結案線索。" :
    finalEvidenceError(level, answers);
  const baseVersion = [sessionNumber, investigation?.answerKey, answers.finalShip, evidenceText, pledge];
  const reportVersion = JSON.stringify(level === "legacy" ? baseVersion : [...baseVersion, level, answers.finalSource, answers.finalLimit, answers.finalNext]);
  const finalCorrect = (preview && preview.finalView !== "questions") || (!verdict && answers.finalApproved === reportVersion);
  function submitFinal() {
    setFinalFeedback(verdict);
    if (verdict) return;
    update("finalApproved", reportVersion);
    playVictoryFanfare();
  }

  if (finalCorrect && showCheckIn) return <div className="task-content">
    <button className="secondary" type="button" onClick={() => setShowCheckIn(false)}>返回結案與證書</button>
    <TeamSelfie key={reportVersion} team={answers.teamName ?? ""} members={answers.members ?? ""} pledge={pledge}
      group={answers.teamGroup ?? ""} session={preview ? null : sessionNumber} claimant={deviceClaimant()} preview={Boolean(preview)} />
  </div>;

  return (
    <>
      <div className="final-hero">
        <p className="eyebrow">FINAL ARCHIVE & CERTIFICATE</p>
        <h1>{allDone ? "六枚碎片已歸檔" : "檔案仍不完整"}</h1>
        <p>
          {allDone
            ? "用本組的 ROV 照片、文物證物袋與結案線索完成沉船身分報告。"
            : `還缺 ${tasks.length - completed.length} 枚碎片，返回未完成的分頁繼續調查。`}
        </p>
        <div className="final-fragments">
          {tasks.map((task) => (
            <span key={task.id} className={completed.includes(task.id) ? "lit" : ""}>
              {completed.includes(task.id) ? task.icon : "?"}
              <small>{task.fragment}</small>
            </span>
          ))}
        </div>
      </div>
      {!allDone ? (
        <div className="locked-panel">
          <span>⌁</span>
          <h2>最終檔案已上鎖</h2>
          <p>每一枚碎片都代表一種證據，不能跳過。</p>
          <button className="primary" onClick={() => navigate(tasks.find((task) => !completed.includes(task.id))?.id ?? "image")}>
            前往未完成任務
          </button>
        </div>
      ) : (
        <div className="task-content">
          <div className="case-clue">
            <b>{investigation?.code ?? "本組"}｜結案線索</b>
            <p>{investigation ? (level === "legacy"
              ? [investigation.era, investigation.area, investigation.event, ...investigation.clues]
              : shipHistories[investigation.id].facts.slice(0, 4)).join("、") + "。" : "正在讀取本組案件…"}</p>
          </div>
          {rovEvidence && <RovEvidencePhotos evidence={rovEvidence} demo={Boolean(preview)} />}
          <Question title="這些線索指向哪艘沉船？">
            {investigation && <Choice
              value={answers.finalShip ?? ""}
              options={investigation.options}
              onChange={(v) => update("finalShip", v)}
            />}
          </Question>
          {level !== "legacy" && <Question title="這三張照片能幫小組確認什麼？">
            <Choice value={answers.finalSource ?? ""} options={[evidenceLink,"光看這三張照片就知道船難原因","只要有船名，文物在哪裡不重要"]} onChange={v=>update("finalSource",v)} />
          </Question>}
          {level !== "elementary" && <Field
            label={level === "legacy" ? "列出至少三項支持判斷的證據（至少10字）" : "用船名照與文物照說明你的判斷（至少12字）"}
            value={answers.finalEvidence ?? ""}
            onChange={(v) => update("finalEvidence", v)}
            multiline
            placeholder={level === "middle" ? "船身照讓我們看到……；文物照顯示……，所以我們判斷……" : "寫出你觀察到的字樣與格位，說明它們支持什麼。"}
          />}
          {level === "high" && <>
            <Question title="哪一項最能說明這批照片的限制？">
              <Choice value={answers.finalLimit ?? ""} options={["能由照片直接得知沉沒年份", evidenceLimit, "兩個格位足以證明船難發生原因"]} onChange={v=>update("finalLimit",v)} />
            </Question>
            <Question title="若要確認船難的日期或原因，下一步怎麼做？">
              <Choice value={answers.finalNext ?? ""} options={["把照片放大後直接推定", "沿用故事傳聞，不查原始資料", nextEvidence]} onChange={v=>update("finalNext",v)} />
            </Question>
          </>}
          {level === "elementary" ? <Question title="選出你們的海洋守護承諾">
            <Choice value={answers.finalPledge ?? ""} options={[unsafePledge,safePledge]} onChange={v=>update("finalPledge",v)} />
          </Question> : <Field
            label="寫下你們的水下文化資產守護承諾（至少8字）"
            value={answers.finalPledge ?? ""}
            onChange={(v) => update("finalPledge", v)}
            multiline
            placeholder="我們承諾……（例如：發現疑似水下文化資產時原地拍照記錄並通報，絕不私自搬動破壞）"
          />}
          {!finalCorrect && <button type="button" className="primary" onClick={submitFinal}>提交結案檢核</button>}
          <div className={`final-status ${finalCorrect ? "success" : ""}`} role="status">
            {finalCorrect
              ? "🎉 恭喜結案成功！全隊已通過考驗，正式獲頒水下文化資產榮譽守護隊證書。"
              : finalFeedback || "完成船名、證據與守護承諾後，按「提交結案檢核」。"}
          </div>

          {/* Certificate Studio: Unlocked when finalCorrect is true */}
          {finalCorrect && (<>
            <div className="task-actions"><button type="button" className="primary" onClick={() => {
              setShowCheckIn(true);
              requestAnimationFrame(() => document.getElementById("team-selfie-title")?.focus());
            }}>前往小組自拍打卡</button></div>
            <CertificateStudio
              group={answers.teamGroup ?? ""}
              teamName={answers.teamName ?? ""}
              members={answers.members ?? ""}
              sessionNumber={sessionNumber}
              preview={Boolean(preview)}
            />
          </>)}

          {!preview && <div className="download-list" style={{ marginTop: "32px" }}>
            {tasks.map((task) => (
              <button key={task.id} onClick={() => downloadPage(task.id)}>
                下載「{task.fragment}」分頁紀錄
              </button>
            ))}
          </div>}
          {!preview && <a className="primary inline-link" href="https://padlet.com/" target="_blank" rel="noreferrer">
            帶著成果前往 Padlet ↗
          </a>}
        </div>
      )}
    </>
  );
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const chars = Array.from(text);
  let line = "";
  let currentY = y;
  chars.forEach((char) => {
    const test = line + char;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = char;
      currentY += lineHeight;
    } else {
      line = test;
    }
  });
  if (line) ctx.fillText(line, x, currentY);
  return currentY + lineHeight;
}
