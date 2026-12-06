import { env } from "cloudflare:workers";
import { groupTaskSequences } from "../../../lib/groupRoutes";
import { artifactCaseFor } from "../../../lib/artifactCases";
import { hullPhotoCell, isSurveyPair } from "../../../lib/rov3d/survey";
import { rovEvidencePrefix, type RovEvidence } from "../../../lib/rov3d/handoff";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const isGroup = (name: string) => Object.hasOwn(groupTaskSequences, name);
const sandboxKey = (session: number, group: string) => `rov-sandbox/${session}/${group}.jpg`;
const teacherAuthorized = (request: Request) => {
  const expected = (env as unknown as { TEACHER_SESSION_TOKEN?: string }).TEACHER_SESSION_TOKEN;
  return Boolean(expected && request.headers.get("cookie")?.split(";").some(part => part.trim() === `teacher_session=${expected}`));
};

export async function PUT(request: Request) {
  const url = new URL(request.url);
  const group = url.searchParams.get("group") ?? "";
  const session = Number(url.searchParams.get("session"));
  const claimant = request.headers.get("X-Group-Claimant") ?? "";
  if (!isGroup(group) || !Number.isSafeInteger(session) || session < 1 || !/^[0-9a-f-]{36}$/i.test(claimant) || request.headers.get("content-type") !== "image/jpeg") return json({ error: "請由本組裝置上傳 JPEG 照片。" }, 400);
  try {
    const row = await env.DB.prepare(`SELECT rov_evidence AS evidence FROM group_progress WHERE group_name = ? AND claimant = ?
      AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)`)
      .bind(group, claimant, session).first<{ evidence: string }>();
    if (!row?.evidence.startsWith(rovEvidencePrefix)) return json({ error: "請先收到本組 ROV 照片。" }, 403);
    const photo = new Uint8Array(await request.arrayBuffer());
    if (photo.length > 500_000) return json({ error: "照片超過大小限制。" }, 413);
    if (photo.length < 4 || photo[0] !== 255 || photo[1] !== 216 || photo[2] !== 255 || photo.at(-2) !== 255 || photo.at(-1) !== 217) return json({ error: "照片格式不正確。" }, 400);
    await env.BUCKET.put(sandboxKey(session, group), photo);
    return json({ saved: true });
  } catch { return json({ error: "沙盒照片未能儲存，請重新上傳。" }, 503); }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const group = url.searchParams.get("group") ?? "";
  const session = Number(url.searchParams.get("session"));
  const claimant = request.headers.get("X-Group-Claimant") ?? "";
  if (url.searchParams.has("sandbox") && teacherAuthorized(request)) {
    if (!isGroup(group) || !Number.isSafeInteger(session) || session < 1) return json({ error: "場次或組別不符" }, 400);
    try {
      const photo = await env.BUCKET.get(sandboxKey(session, group));
      return photo ? new Response(photo.body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } }) : json({ error: "本組尚未上傳沙盒照片" }, 404);
    } catch { return json({ error: "照片讀取失敗" }, 503); }
  }
  if (!isGroup(group) || !Number.isInteger(session) || session < 1 || !/^[0-9a-f-]{36}$/i.test(claimant))
    return json({ error: "請先登記組別" }, 400);
  try {
    const row = await env.DB.prepare(`
      SELECT rov_evidence AS evidence FROM group_progress WHERE group_name = ? AND claimant = ?
      AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
    `).bind(group, claimant, session).first<{ evidence: string }>();
    if (!row) return json({ error: "無法讀取本場次的組別證據" }, 404);
    if (!row.evidence.startsWith(rovEvidencePrefix)) return json({ evidence: null });
    if (url.searchParams.has("sandbox")) return json({ saved: Boolean(await env.BUCKET.head(sandboxKey(session, group))) });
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
    if (raw.length > 950_000) return json({ error: "照片太大，請重新拍攝" }, 413);
    const { group, session, evidence } = JSON.parse(raw) as { group: string; session: number; evidence: RovEvidence };
    if (typeof group !== "string" || !isGroup(group) || !Number.isInteger(session) || session < 1)
      return json({ error: "請選擇本場次的組別" }, 400);
    if (evidence?.zone !== String(artifactCaseFor(session, group)?.zone))
      return json({ error: "探索區域不符。請從本組指定的案件海域重新出發。" }, 409);
    if (!evidence || !isSurveyPair(evidence.zone, evidence.artifactCells) ||
        !Array.isArray(evidence.photos) || evidence.photos.length !== 3 ||
        ![hullPhotoCell,...evidence.artifactCells].every(cell => evidence.photos.some(photo => photo?.cell === cell &&
          typeof photo.png === "string" && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(photo.png)))) {
      return json({ error: "必須附一張船名照與兩張不同格位的文物照" }, 400);
    }
    const key = `${rovEvidencePrefix}${session}/${crypto.randomUUID()}.json`;
    await env.BUCKET.put(key, JSON.stringify({ evidence }));
    try {
      const result = await env.DB.prepare(`
        UPDATE group_progress SET rov_evidence = ? WHERE group_name = ? AND claimant <> '' AND rov_evidence NOT LIKE ?
        AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
      `).bind(key,group,`${rovEvidencePrefix}%`,session).run();
      if (result.meta.changes) return json({ sent: true });
      await env.BUCKET.delete(key);
      return json({ error: "這組未登記、已收到證據，或場次已更新。請確認後再操作。" }, 409);
    } catch (error) {
      // A database timeout can occur after commit; do not delete a possibly referenced object.
      throw error;
    }
  } catch { return json({ error: "送出失敗，請稍後重試；照片仍留在操作畫面。" }, 503); }
}
