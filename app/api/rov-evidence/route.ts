import { env } from "cloudflare:workers";
import { groupTaskSequences } from "../../../lib/groupRoutes";
import { hullPhotoCell, surveyCells, surveys } from "../../../lib/rov3d/survey";
import type { RovEvidence } from "../../../lib/rov3d/handoff";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const isGroup = (name: string) => Object.hasOwn(groupTaskSequences, name);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const group = url.searchParams.get("group") ?? "";
  const session = Number(url.searchParams.get("session"));
  const claimant = request.headers.get("X-Group-Claimant") ?? "";
  if (!isGroup(group) || !Number.isInteger(session) || session < 1 || !/^[0-9a-f-]{36}$/i.test(claimant))
    return json({ error: "請先登記組別" }, 400);
  try {
    const row = await env.DB.prepare(`
      SELECT rov_evidence AS evidence FROM group_progress WHERE group_name = ? AND claimant = ?
      AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
    `).bind(group, claimant, session).first<{ evidence: string }>();
    if (!row) return json({ error: "無法讀取本場次的組別證據" }, 404);
    if (!row.evidence) return json({ evidence: null });
    const object = await env.BUCKET.get(row.evidence);
    if (!object) return json({ error: "照片尚未能讀取，請稍後再試" }, 503);
    return new Response(object.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return json({ error: "無法讀取 ROV 照片，請稍後再試" }, 503); }
}

export async function POST(request: Request) {
  const runtime = env as unknown as { TEACHER_SESSION_TOKEN?: string };
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith("teacher_session="))?.slice("teacher_session=".length);
  if (!token || token !== runtime.TEACHER_SESSION_TOKEN) return json({ error: "請先登入教師頁面" }, 401);
  try {
    const raw = await request.text();
    if (raw.length > 700_000) return json({ error: "照片太大，請重新拍攝" }, 413);
    const { group, session, evidence } = JSON.parse(raw) as { group: string; session: number; evidence: RovEvidence };
    if (typeof group !== "string" || !isGroup(group) || !Number.isInteger(session) || session < 1)
      return json({ error: "請選擇本場次的組別" }, 400);
    const survey = /^[1-6]$/.test(evidence?.zone) ? surveys[Number(evidence.zone)-1] : undefined;
    if (!survey || !survey.evidence.some(i => surveyCells[i] === evidence.artifactCell) ||
        !Array.isArray(evidence.photos) || evidence.photos.length !== 2 ||
        ![hullPhotoCell,evidence.artifactCell].every(cell => evidence.photos.some(photo => photo?.cell === cell &&
          typeof photo.png === "string" && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(photo.png)))) {
      return json({ error: "必須附一張船名照與一張探方文物照" }, 400);
    }
    const key = `rov-evidence/${session}/${crypto.randomUUID()}.json`;
    await env.BUCKET.put(key, JSON.stringify({ evidence }));
    try {
      const result = await env.DB.prepare(`
        UPDATE group_progress SET rov_evidence = ? WHERE group_name = ? AND claimant <> '' AND rov_evidence = ''
        AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
      `).bind(key,group,session).run();
      if (result.meta.changes) return json({ sent: true });
      await env.BUCKET.delete(key);
      return json({ error: "這組未登記、已收到證據，或場次已更新。請確認後再操作。" }, 409);
    } catch (error) {
      // A database timeout can occur after commit; do not delete a possibly referenced object.
      throw error;
    }
  } catch { return json({ error: "送出失敗，請稍後重試；照片仍留在操作畫面。" }, 503); }
}
