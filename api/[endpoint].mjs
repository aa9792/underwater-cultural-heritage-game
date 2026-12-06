const routes = new Map([
  ["session", new Set(["GET","POST"])],
  ["progress", new Set(["GET","POST"])],
  ["rov-evidence", new Set(["GET","POST","PUT"])],
  ["check-in", new Set(["GET","POST","DELETE"])],
  ["teacher-login", new Set(["POST"])],
  ["teacher-logout", new Set(["POST"])],
]);
const privateHeaders = { "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff" };
const error = (status, message) => Response.json({ error:message }, { status, headers:privateHeaders });
const bodyLimit = 1_000_000;
// Public URLs only. No storage or teacher credentials are held by Vercel config.
const classroomOrigin = "https://underwater-cultural-heritage-game.vercel.app";
const classroomBackend = "https://underwater-archive-mission.janejane87925186.chatgpt.site";

function httpsOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value ? value : null;
  } catch { return null; }
}

async function boundedBody(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(bodyLimit);
  let size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) return bytes.subarray(0,size);
    if (size + value.length > bodyLimit) {
      await reader.cancel();
      throw new RangeError("body too large");
    }
    bytes.set(value,size);
    size += value.length;
  }
}

export async function relay(request, env = process.env, upstreamFetch = fetch) {
  const url = new URL(request.url);
  const endpoint = /^\/api\/([a-z-]+)\/?$/.exec(url.pathname)?.[1];
  if (!endpoint || !routes.get(endpoint)?.has(request.method)) return error(404,"沒有這個服務路徑");
  const productionProject = env.VERCEL_PROJECT_PRODUCTION_URL === new URL(classroomOrigin).hostname;
  const origin = productionProject ? classroomOrigin : httpsOrigin(env.CLASSROOM_CANONICAL_ORIGIN);
  const upstream = productionProject ? classroomBackend : httpsOrigin(env.CLASSROOM_BACKEND_ORIGIN);
  const enabled = env.CLASSROOM_RELAY_ENABLED !== "false" && (productionProject || env.CLASSROOM_RELAY_ENABLED === "true");
  // Neither dotted deployment URLs nor other projects are the approved classroom origin.
  if (env.VERCEL_ENV !== "production" || !enabled ||
      !origin || !upstream || origin === upstream || url.origin !== origin) return error(503,"測試部署：尚未連接課堂資料");
  if (request.method !== "GET" && request.headers.get("origin") !== origin)
    return error(403,"只接受本站送出的操作");
  if (request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin")
    return error(403,"來源不符");
  const headers = new Headers();
  for (const key of ["content-type","x-group-claimant","x-check-in-pledge"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key,value);
  }
  const cookie = request.headers.get("cookie")?.split(";").map(part=>part.trim())
    .find(part=>/^teacher_session=[a-zA-Z0-9._~%+=/-]+$/.test(part));
  if (cookie) headers.set("cookie",cookie);
  if (request.method !== "GET") headers.set("origin",upstream);
  const to = new URL(`/api/${endpoint}/`,upstream);
  to.search = url.search;
  let body;
  try { body = await boundedBody(request); }
  catch { return error(413,"資料超過可傳送大小"); }
  try {
    const result = await upstreamFetch(to, { method:request.method, headers, body, redirect:"manual", signal:AbortSignal.timeout(20000) });
    if (result.status >= 300 && result.status < 400) return error(502,"後端回應異常");
    const output = new Headers(privateHeaders);
    output.set("Content-Type",result.headers.get("content-type") || "application/octet-stream");
    if (endpoint === "teacher-login" || endpoint === "teacher-logout") {
      for (const value of result.headers.getSetCookie()) {
        if (/^teacher_session=/.test(value) && !/;\s*domain=/i.test(value))
          output.append("Set-Cookie",value);
      }
    }
    return new Response(result.body,{ status:result.status, headers:output });
  } catch {
    return error(502,"課堂服務暫時無法連線");
  }
}

export default { fetch: request => relay(request) };
