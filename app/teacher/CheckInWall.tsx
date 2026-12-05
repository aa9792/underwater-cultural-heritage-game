"use client";

import { useEffect, useState } from "react";

type Photo = { session: number; index: number; group: string; team: string; members: string; pledge: string; uploaded: string };
const route = "/api/check-in/";
const photoUrl = (photo: Photo) => `${route}?session=${photo.session}&group=${photo.index}`;

export default function CheckInWall() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(next?: string, signal?: AbortSignal) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(next ? route + "?cursor=" + encodeURIComponent(next) : route, { signal, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPhotos(items => next ? [...items, ...data.photos] : data.photos);
      setCursor(data.cursor);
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
    {!loading && !photos.length && !error && <p>還沒有小組上傳合照。</p>}
    <div className="check-in-wall-grid">
      {photos.map(photo => <article className="check-in-card" key={photoUrl(photo)}>
        <header><span>水下考古探險認證書</span><small>任務完成</small></header>
        <img src={photoUrl(photo)} alt={`${photo.team || photo.group}的小組合照`} loading="lazy" width="800" height="600" />
        <div>
          <span className="check-in-card-label">小組隊名</span>
          <h3>{photo.team || photo.group}</h3>
          <dl>
            <dt>小組成員</dt><dd>{photo.members || "舊卡未留存"}</dd>
            <dt>海洋守護承諾</dt><dd>{photo.pledge || "舊卡未留存"}</dd>
          </dl>
          <p>第 {photo.session} 場 ・ {photo.group}</p>
          <time dateTime={photo.uploaded}>{new Date(photo.uploaded).toLocaleString("zh-TW", { timeZone:"Asia/Taipei" })}</time>
          <div><button type="button" className="secondary" disabled={loading} onClick={() => void remove(photo)}>移除照片</button></div>
        </div>
      </article>)}
    </div>
    {cursor && <button type="button" className="secondary" disabled={loading} onClick={() => void load(cursor)}>載入更多照片</button>}
  </section>;
}
