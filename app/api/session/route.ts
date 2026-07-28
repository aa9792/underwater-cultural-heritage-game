import { env } from "cloudflare:workers";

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
    "SELECT session_number AS sessionNumber, updated_at AS updatedAt FROM activity_session WHERE key = 'current'",
  ).first<{ sessionNumber: number; updatedAt: string }>();
  return row ?? { sessionNumber: 1, updatedAt: new Date().toISOString() };
};

export async function GET() {
  try {
    return Response.json(await ensureSession());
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
  try {
    const current = await ensureSession();
    const nextSession = current.sessionNumber + 1;
    const updatedAt = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE activity_session SET session_number = ?, updated_at = ? WHERE key = 'current'",
      ).bind(nextSession, updatedAt),
      env.DB.prepare("DELETE FROM group_progress"),
    ]);
    return Response.json({ sessionNumber: nextSession, updatedAt });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "無法建立新場次" },
      { status: 500 },
    );
  }
}
