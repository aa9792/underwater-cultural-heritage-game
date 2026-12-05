import { env } from "cloudflare:workers";
import { getDb } from "../../../db";
import { groupProgress } from "../../../db/schema";

import { groupNames, taskCycle } from "../../../lib/groupRoutes";
import { rovEvidencePrefix } from "../../../lib/rov3d/handoff";

const allowedGroups = new Set<string>(groupNames);
const allowedTasks = new Set<string>(taskCycle);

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
      groups: rows.map(({ group, teamName, members, completed, updatedAt, rovEvidence }) => ({
        group, teamName, members, updatedAt, completed: parseCompleted(completed), rovEvidenceSent: rovEvidence.startsWith(rovEvidencePrefix),
      })),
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
      claimant?: string;
      claimOnly?: boolean;
    };
    const group = payload.group?.trim() ?? "";
    if (!allowedGroups.has(group)) {
      return Response.json({ error: "小組色別不正確" }, { status: 400 });
    }
    const claimant = payload.claimant ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(claimant)) {
      return Response.json({ error: "請重新整理，再登記組別" }, { status: 400 });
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

    if (payload.claimOnly === true) {
      const result = await env.DB.prepare(`
        INSERT INTO group_progress (group_name, claimant, updated_at)
        SELECT ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
          AND NOT EXISTS (SELECT 1 FROM group_progress WHERE claimant = ? AND group_name <> ?)
        ON CONFLICT(group_name) DO UPDATE SET claimant = excluded.claimant
        WHERE group_progress.claimant IN ('', excluded.claimant)
      `).bind(group, claimant, new Date().toISOString(), session.sessionNumber, claimant, group).run();
      return result.meta.changes ? Response.json({ claimed: true }) :
        Response.json({ error: "這個組別已被登記，或活動場次已更新。", code: "group_unavailable" }, { status: 409 });
    }

    const incoming = Array.isArray(payload.completed)
      ? payload.completed.filter((item) => allowedTasks.has(item))
      : [];
    const result = await env.DB.prepare(`
      UPDATE group_progress SET team_name = ?, members = ?, updated_at = ?,
        completed = (SELECT json_group_array(value) FROM
          (SELECT value FROM json_each(group_progress.completed) UNION SELECT value FROM json_each(?)))
      WHERE group_name = ? AND claimant = ?
        AND EXISTS (SELECT 1 FROM activity_session WHERE key = 'current' AND session_number = ?)
    `).bind(payload.teamName?.trim().slice(0, 80) ?? "", payload.members?.trim().slice(0, 200) ?? "",
      new Date().toISOString(), JSON.stringify(incoming), group, claimant, session.sessionNumber).run();
    return result.meta.changes ? Response.json({ saved: true }) :
      Response.json({ error: "本裝置尚未登記此組別", code: "group_unavailable" }, { status: 409 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "無法同步小組進度" },
      { status: 500 },
    );
  }
}
