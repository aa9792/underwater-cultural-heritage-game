import { env } from "cloudflare:workers";

export async function POST(request: Request) {
  const runtime = env as unknown as {
    TEACHER_PASSWORD?: string;
    TEACHER_SESSION_TOKEN?: string;
  };
  const payload = (await request.json()) as { password?: string };
  if (!runtime.TEACHER_PASSWORD || !runtime.TEACHER_SESSION_TOKEN) {
    return Response.json({ error: "教師登入尚未設定" }, { status: 503 });
  }
  if (payload.password !== runtime.TEACHER_PASSWORD) {
    return Response.json({ error: "密碼不正確" }, { status: 401 });
  }
  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": `teacher_session=${runtime.TEACHER_SESSION_TOKEN}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`,
    },
  });
}
