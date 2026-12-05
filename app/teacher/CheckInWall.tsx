"use client";

import { useEffect, useRef, useState } from "react";

type Photo = { session: number; index: number; group: string; team: string; members: string; pledge: string; uploaded: string };
const route = "/api/check-in/";
const photoUrl = (photo: Photo) => `${route}?session=${photo.session}&group=${photo.index}`;

export default function CheckInWall() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openSessions, setOpenSessions] = useState<Record<number, boolean>>({});
  const [selected, setSelected] = useState<Photo | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const sessions = [...new Set(photos.map(photo => photo.session))].sort((a, b) => b - a);

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected]);

  async function load(next?: string, signal?: AbortSignal) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(next ? route + "?cursor=" + encodeURIComponent(next) : route, { signal, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPhotos(items => next ? [...items, ...data.photos] : data.photos);
      setCursor(data.cursor);
      if (!next) setOpenSessions({});
    } catch (error) {
      if (!signal?.aborted) setError(error instanceof Error ? error.message : "無法讀取照片");
    } finally { if (!signal?.aborted) setLoading(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => controller.abort();
  }, []);

  async function remove(photo: Photo) {
    if (!window.confirm(`永久移除第 ${photo.session} 場 ${photo.group} 的打卡照片？`)) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(photoUrl(photo), { method: "DELETE" });
      if (!response.ok) throw new Error("無法移除照片，請重試");
      setPhotos(items => items.filter(item => photoUrl(item) !== photoUrl(photo)));
      dialog.current?.close();
    } catch (error) { setError(error instanceof Error ? error.message : "無法移除照片"); }
    finally { setLoading(false); }
  }

  return <section className="check-in-wall" aria-labelledby="check-in-wall-title">
    <p className="eyebrow">EXPEDITION FIELD NOTES</p>
    <h2 id="check-in-wall-title">小組探險打卡牆</h2>
    <p>僅教師可見。開新場次不會清除以往的合照。</p>
    <button type="button" className="secondary" disabled={loading} onClick={() => void load()}>重新整理打卡牆</button>
    {error && <p role="alert">{error}</p>}
    {loading && <p role="status">處理中…</p>}
    {!loading && !photos.length && !error && <p>{cursor ? "近期場次尚無合照，可載入更早場次。" : "還沒有小組上傳合照。"}</p>}
    {sessions.map((session, position) => {
      const cards = photos.filter(photo => photo.session === session);
      const expanded = openSessions[session] ?? position === 0;
      return <section className="check-in-session" key={session}>
        <h3><button type="button" aria-expanded={expanded} aria-controls={`check-in-session-${session}`}
          onClick={() => setOpenSessions(previous => ({ ...previous, [session]: !expanded }))}>
          第 {session} 場 <span>{cards.length} 張 · {expanded ? "收合" : "展開"}</span>
        </button></h3>
        <div id={`check-in-session-${session}`} hidden={!expanded}>
          {expanded && <div className="check-in-wall-grid">{cards.map(photo => (
            <button className="check-in-card check-in-thumbnail" type="button" key={photoUrl(photo)}
              onClick={() => setSelected(photo)} aria-label={`查看第 ${session} 場 ${photo.team || photo.group} 的完整紀念卡`}>
              <img src={photoUrl(photo)} alt="" loading="lazy" width="800" height="600" />
              <strong>{photo.team || photo.group}</strong>
              <small>第 {session} 場 ・ {photo.group}</small>
            </button>
          ))}</div>}
        </div>
      </section>;
    })}
    <dialog ref={dialog} className="check-in-dialog" aria-labelledby="check-in-detail-title" onClose={() => setSelected(null)}>
      {selected && <article className="check-in-card check-in-detail">
        <header><span>水下考古探險認證書</span><small>任務完成</small></header>
        <img src={photoUrl(selected)} alt={`${selected.team || selected.group}的小組合照`} width="800" height="600" />
        <div>
          <span className="check-in-card-label">小組隊名</span>
          <h3 id="check-in-detail-title">{selected.team || selected.group}</h3>
          <dl>
            <dt>小組成員</dt><dd>{selected.members || "舊卡未留存"}</dd>
            <dt>海洋守護承諾</dt><dd>{selected.pledge || "舊卡未留存"}</dd>
          </dl>
          <p>第 {selected.session} 場 ・ {selected.group}</p>
          <time dateTime={selected.uploaded}>{new Date(selected.uploaded).toLocaleString("zh-TW", { timeZone:"Asia/Taipei" })}</time>
          {error && <p role="alert">{error}</p>}
          <div className="task-actions">
            <button type="button" className="primary" autoFocus onClick={() => dialog.current?.close()}>關閉紀念卡</button>
            <button type="button" className="secondary" disabled={loading} onClick={() => void remove(selected)}>移除照片</button>
          </div>
        </div>
      </article>}
    </dialog>
    {cursor && <button type="button" className="secondary" disabled={loading} onClick={() => void load(cursor)}>載入更早場次</button>}
  </section>;
}
