import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/api/check-in/route.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

test("only the registered group can upload; teacher access and history are separate", async () => {
  const files = new Map();
  let session = 2;
  let complete = false;
  const headers = { cookie: "teacher_session=test-token" };
  const claimant = "12345678-abcd-1234-abcd-123456789abc";
  const tasks = ["image", "heritage", "tools", "rov", "morse", "artifact"];
  const env = {
    TEACHER_SESSION_TOKEN: "test-token",
    DB: { prepare: () => ({ first: async () => ({ session }), bind: (group, token, number) => ({ first: async () =>
      group === "藍組" && token === claimant && number === session
        ? { team:"海洋隊", members:"小海、小藍", completed:JSON.stringify(complete ? tasks : []) } : null }) }) },
    BUCKET: {
      put: async (key, body, options) => {
        assert.equal(options.onlyIf.etagDoesNotMatch, "*");
        if (files.has(key)) return null;
        files.set(key, { key, body, customMetadata: options.customMetadata, uploaded: new Date() });
        return files.get(key);
      },
      get: async key => files.get(key),
      list: async ({ prefix }) => ({ objects: [...files.values()].filter(file => file.key.startsWith(prefix)), truncated: false }),
      delete: async key => files.delete(key),
    },
  };
  const routes = {};
  runInNewContext(compiled, {
    exports: routes, Response, URL, Uint8Array, TextEncoder,
    require: name => name === "cloudflare:workers" ? { env } : { groupNames: ["藍組"], taskCycle: tasks },
  });
  const url = "https://class.example/api/check-in/?session=2&group=1";
  const pledge = "我們承諾不移動水下文物";
  const upload = (token = claimant, body = Uint8Array.of(255,216,255,0,255,217)) =>
    routes.POST(new Request(url, { method:"POST", headers: { "X-Group-Claimant":token,
      "X-Check-In-Pledge":encodeURIComponent(pledge), "Content-Type":"image/jpeg" }, body }));
  assert.equal((await upload()).status, 403);
  complete = true;
  assert.equal((await upload(claimant, Uint8Array.of(1,2))).status, 400);
  assert.equal((await upload("00000000-abcd-1234-abcd-123456789abc")).status, 403);
  assert.equal((await upload()).status, 200);
  assert.equal((await upload()).status, 409);
  session++;
  assert.equal((await upload()).status, 403);
  assert.equal((await routes.GET(new Request(url))).status, 401);
  assert.equal((await routes.GET(new Request(url, { headers }))).headers.get("content-type"), "image/jpeg");
  const list = await routes.GET(new Request(new URL(url).origin + "/api/check-in/", { headers }));
  const [card] = (await list.json()).photos;
  assert.equal(card.session, 2);
  assert.equal(card.team, "海洋隊");
  assert.equal(card.members, "小海、小藍");
  assert.equal(card.pledge, pledge);
  session = 14;
  const newest = await (await routes.GET(new Request(new URL(url).origin + "/api/check-in/", { headers }))).json();
  assert.equal(newest.cursor, "2");
  assert.equal(newest.photos.length, 0);
  const earlier = await (await routes.GET(new Request(new URL(url).origin + "/api/check-in/?cursor=2", { headers }))).json();
  assert.equal(earlier.photos[0].session, 2);
  assert.equal((await routes.DELETE(new Request(url, { method:"DELETE", headers }))).status, 403);
  assert.equal((await routes.DELETE(new Request(url, { method:"DELETE", headers:{...headers, origin:new URL(url).origin} }))).status, 200);
  assert.equal((await routes.GET(new Request(url, { headers }))).status, 404);
});
