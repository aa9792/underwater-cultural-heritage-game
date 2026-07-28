import { eq } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { getDb } from "../../../db";
import { groupProgress } from "../../../db/schema";

const allowedGroups = new Set(["藍組", "黃組", "紅組", "綠組"]);
const allowedTasks = new Set(["image", "heritage", "tools", "rov", "morse", "artifact"]);

const parseCompleted = (value: string) => {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && allowedTasks.has(item))
      : [];
  } catch {
    return [];
  }
};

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

export async function GET(request: Request) {
  if (!hasTeacherSession(request)) {
    return Response.json({ error: "需要教師登入" }, { status: 401 });
  }
  try {
    const db = getDb();
    const rows = await db.select().from(groupProgress);
    return Response.json({
      groups: rows.map((row) => ({ ...row, completed: parseCompleted(row.completed) })),
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "無法讀取小組進度" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      group?: string;
      teamName?: string;
      members?: string;
      completed?: string[];
      sessionNumber?: number;
    };
    const group = payload.group?.trim() ?? "";
    if (!allowedGroups.has(group)) {
      return Response.json({ error: "小組色別不正確" }, { status: 400 });
    }
    const session = await env.DB.prepare(
      "SELECT session_number AS sessionNumber FROM activity_session WHERE key = 'current'",
    ).first<{ sessionNumber: number }>();
    if (!session || payload.sessionNumber !== session.sessionNumber) {
      return Response.json(
        { error: "活動場次已更新", sessionNumber: session?.sessionNumber ?? 1 },
        { status: 409 },
      );
    }

    const incoming = Array.isArray(payload.completed)
      ? payload.completed.filter((item) => allowedTasks.has(item))
      : [];
    const db = getDb();
    const [existing] = await db.select().from(groupProgress).where(eq(groupProgress.group, group)).limit(1);
    const merged = [...new Set([...(existing ? parseCompleted(existing.completed) : []), ...incoming])];
    const values = {
      group,
      teamName: payload.teamName?.trim().slice(0, 80) ?? "",
      members: payload.members?.trim().slice(0, 200) ?? "",
      completed: JSON.stringify(merged),
      updatedAt: new Date().toISOString(),
    };

    await db
      .insert(groupProgress)
      .values(values)
      .onConflictDoUpdate({
        target: groupProgress.group,
        set: {
          teamName: values.teamName,
          members: values.members,
          completed: values.completed,
          updatedAt: values.updatedAt,
        },
      });

    return Response.json({ group: { ...values, completed: merged } });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "無法同步小組進度" },
      { status: 500 },
    );
  }
}
