import { env } from "cloudflare:workers";
import { isClassroomLevel } from "../../../lib/learningLevels";

const hasTeacherSession = (request: Request) => {
  const runtime = env as unknown as { TEACHER_SESSION_TOKEN?: string };
  const expected = runtime.TEACHER_SESSION_TOKEN;
  if (!expected) return false;
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("teacher_session="))
    ?.slice("teacher_session=".length);
  return token === expected;
};

const ensureSession = async () => {
  const db = env.DB;
  await db.prepare(
    "INSERT OR IGNORE INTO activity_session (key, session_number, updated_at) VALUES ('current', 1, ?)",
  ).bind(new Date().toISOString()).run();
  const row = await db.prepare(
    "SELECT session_number AS sessionNumber, updated_at AS updatedAt, level FROM activity_session WHERE key = 'current'",
  ).first<{ sessionNumber: number; updatedAt: string; level: string }>();
  return row ?? { sessionNumber: 1, updatedAt: new Date().toISOString(), level: "legacy" };
};

export async function GET(request: Request) {
  try {
    const session = await ensureSession();
    const claimant = request.headers.get("X-Group-Claimant") ?? "";
    const { results } = await env.DB.prepare(
      "SELECT group_name AS name, claimant = ? AS mine FROM group_progress WHERE claimant <> '' AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)",
    ).bind(claimant, session.sessionNumber).all<{ name: string; mine: number }>();
    return Response.json({ ...session, occupied: results.map(row => row.name), ownGroup: results.find(row => row.mine)?.name }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "無法讀取活動場次" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  if (!hasTeacherSession(request)) {
    return Response.json({ error: "需要教師登入" }, { status: 401 });
  }
  const payload = await request.json().catch(() => null) as { level?: unknown } | null;
  const level = payload?.level;
  if (!isClassroomLevel(level)) return Response.json({ error:"請選擇國小、國中或高中。" }, { status:400 });
  try {
    await ensureSession();
    const updatedAt = new Date().toISOString();
    const [session] = await env.DB.batch<{ sessionNumber: number }>([
      env.DB.prepare(
        "UPDATE activity_session SET session_number = session_number + 1, updated_at = ?, level = ? WHERE key = 'current' RETURNING session_number AS sessionNumber",
      ).bind(updatedAt, level),
      env.DB.prepare("DELETE FROM group_progress"),
    ]);
    return Response.json({ sessionNumber: session.results[0].sessionNumber, updatedAt, level });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "無法建立新場次" },
      { status: 500 },
    );
  }
}
