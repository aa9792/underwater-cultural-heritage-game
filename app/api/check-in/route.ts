import { env } from "cloudflare:workers";
import { groupNames, taskCycle } from "../../../lib/groupRoutes";

const prefix = "classroom-check-in/";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (value: unknown, status = 200) => Response.json(value, { status, headers });
const groupAt = (value: number) => groupNames[value - 1];
function teacher(request: Request) {
  const expected = (env as unknown as { TEACHER_SESSION_TOKEN?: string }).TEACHER_SESSION_TOKEN;
  return Boolean(expected && request.headers.get("cookie")?.split(";").some(part => part.trim() === "teacher_session=" + expected));
}
function keyFor(request: Request) {
  const params = new URL(request.url).searchParams;
  const session = Number(params.get("session"));
  const index = Number(params.get("group"));
  return Number.isSafeInteger(session) && session > 0 && Number.isInteger(index) && groupAt(index)
    ? { session, index, key: `${prefix}${session}/${index}.jpg` } : null;
}

export async function GET(request: Request) {
  if (!teacher(request)) return json({ error: "請先登入教師頁面" }, 401);
  try {
    const params = new URL(request.url).searchParams;
    if (params.has("group")) {
      const target = keyFor(request);
      const photo = target && await env.BUCKET.get(target.key);
      return photo ? new Response(photo.body, { headers: { ...headers, "Content-Type": "image/jpeg" } })
        : json({ error: "找不到照片" }, 404);
    }
    const current = await env.DB.prepare("SELECT session_number AS session FROM activity_session WHERE key = 'current'").first<{ session: number }>();
    const requested = Number(params.get("cursor") ?? current?.session ?? 1);
    if (!Number.isSafeInteger(requested) || requested < 1) return json({ error: "場次頁碼無效" }, 400);
    const start = Math.min(requested, current?.session ?? 1);
    const end = Math.max(1, start - 11);
    const pages = await Promise.all(Array.from({ length: start - end + 1 }, (_, offset) =>
      env.BUCKET.list({ prefix: `${prefix}${start - offset}/`, limit: groupNames.length, include: ["customMetadata"] })));
    const photos = pages.flatMap(page => page.objects).flatMap(object => {
      const match = /^(\d+)\/(\d+)\.jpg$/.exec(object.key.slice(prefix.length));
      if (!match || !groupAt(Number(match[2]))) return [];
      return [{ session: Number(match[1]), index: Number(match[2]), group: groupAt(Number(match[2])),
        team: object.customMetadata?.team ?? "", members: object.customMetadata?.members ?? "",
        pledge: object.customMetadata?.pledge ?? "", uploaded: object.uploaded.toISOString() }];
    }).sort((a,b) => b.uploaded.localeCompare(a.uploaded));
    return json({ photos, cursor: end > 1 ? String(end - 1) : null });
  } catch { return json({ error: "暫時無法讀取打卡牆" }, 503); }
}

export async function DELETE(request: Request) {
  if (!teacher(request)) return json({ error: "請先登入教師頁面" }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return json({ error: "來源不符" }, 403);
  const target = keyFor(request);
  if (!target) return json({ error: "找不到打卡紀錄" }, 400);
  try { await env.BUCKET.delete(target.key); return json({ deleted: true }); }
  catch { return json({ error: "無法移除照片，請重試" }, 503); }
}

export async function POST(request: Request) {
  const target = keyFor(request);
  const claimant = request.headers.get("X-Group-Claimant") ?? "";
  if (!target || !/^[0-9a-f-]{36}$/i.test(claimant)) return json({ error: "請先登記組別" }, 400);
  if (request.headers.get("content-type") !== "image/jpeg" || !request.body)
    return json({ error: "只接受 JPEG 照片" }, 415);
  let pledge: string;
  try { pledge = decodeURIComponent(request.headers.get("X-Check-In-Pledge") ?? "").trim(); }
  catch { return json({ error: "承諾文字格式不正確" }, 400); }
  if (pledge.length < 8) return json({ error: "請先完成至少 8 字的守護承諾" }, 400);
  try {
    const row = await env.DB.prepare(`
      SELECT team_name AS team, members, completed FROM group_progress WHERE group_name = ? AND claimant = ?
      AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
    `).bind(groupAt(target.index), claimant, target.session).first<{ team: string; members: string; completed: string }>();
    if (!row || !taskCycle.every(task => JSON.parse(row.completed).includes(task)))
      return json({ error: "本裝置需完成本場六關，若剛過關請稍後再試。" }, 403);
    if (!row.team.trim() || !row.members.trim()) return json({ error: "請先填好隊名與成員，再上傳紀念卡。" }, 400);
    const metadata = { team: row.team, members: row.members, pledge };
    if (new TextEncoder().encode(JSON.stringify(metadata)).length > 1850)
      return json({ error: "紀念卡的文字太長，請精簡守護承諾後再試。" }, 413);
    const reader = request.body.getReader();
    const bytes = new Uint8Array(500_000);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > bytes.length) {
        await reader.cancel();
        return json({ error: "照片太大，請選擇另一張照片" }, 413);
      }
      bytes.set(value, size);
      size += value.length;
    }
    if (size < 5 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes[size-2] !== 255 || bytes[size-1] !== 217)
      return json({ error: "照片格式不正確" }, 400);
    const photo = await env.BUCKET.put(target.key, bytes.subarray(0,size), {
      onlyIf: { etagDoesNotMatch: "*" }, customMetadata: metadata,
    });
    return photo ? json({ saved: true }) : json({ error: "本場這組已有打卡照片。如需更換，請先請教師移除原照。" }, 409);
  } catch { return json({ error: "上傳失敗，請稍後再試。" }, 503); }
}
