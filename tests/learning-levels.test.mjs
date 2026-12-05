import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as levels from "../lib/learningLevels.ts";

test("each level requires its intended concluding work", () => {
  const basic = { finalSource: levels.evidenceLink, finalPledge: levels.safePledge };
  assert.equal(levels.finalEvidenceError("elementary", basic), "");
  assert.notEqual(levels.finalEvidenceError("elementary", { ...basic, finalPledge: levels.unsafePledge }), "");
  assert.notEqual(levels.finalEvidenceError("middle", basic), "");
  const middle = { ...basic, finalEvidence:"船名照記下名稱；文物照記下兩件文物的位置。" };
  assert.equal(levels.finalEvidenceError("middle", middle), "");
  assert.notEqual(levels.finalEvidenceError("high", middle), "");
  assert.equal(levels.finalEvidenceError("high", { ...middle, finalLimit:levels.evidenceLimit, finalNext:levels.nextEvidence }), "");
  assert.equal(levels.finalEvidenceError("legacy", { finalPledge:middle.finalPledge, finalEvidence:middle.finalEvidence }), "");
});

test("only the teacher can open a session, and a valid level is a prerequisite", async () => {
  let changes = 0;
  const env = { TEACHER_SESSION_TOKEN:"test-token", DB: {
    prepare: sql => ({ sql, bind: (...values) => ({ values, run: async () => {} }),
      first: async () => ({ sessionNumber:3, level:"legacy" }) }),
    batch: async ([update, clear]) => {
      assert.equal(update.values[1], "middle");
      assert.match(clear.sql, /DELETE FROM group_progress/);
      changes++;
      return [{ results:[{ sessionNumber:4 }] }];
    },
  } };
  const routes = {};
  const source = readFileSync(new URL("../app/api/session/route.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(compiled, { exports:routes, Response, Date, require:name => name === "cloudflare:workers" ? { env } : levels });
  const post = (level, authenticated=true) => routes.POST(new Request("https://example.test/api/session/", {
    method:"POST", headers:{ "Content-Type":"application/json", ...(authenticated ? { cookie:"teacher_session=test-token" } : {}) },
    body:JSON.stringify({ level }),
  }));
  assert.equal((await post("middle",false)).status,401);
  assert.equal((await post("legacy")).status,400);
  assert.equal(changes,0);
  const opened = await (await post("middle")).json();
  assert.equal(opened.level,"middle");
  assert.equal(opened.sessionNumber,4);
  assert.equal(changes,1);
});
