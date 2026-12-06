import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { relay } from "../api/[endpoint].mjs";

test("Vercel relay and actual classroom routes enforce login and group boundaries", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const dir = new URL("../drizzle/",import.meta.url);
    for (const name of readdirSync(dir).filter(name=>name.endsWith(".sql")).sort())
      db.exec(readFileSync(new URL(name,dir),"utf8"));
    const student = "10000000-0000-4000-8000-000000000001";
    const other = "10000000-0000-4000-8000-000000000002";
    const taskCycle = ["rov","artifact","tools","image","morse","heritage"];
    const groups = { 藍組:taskCycle, 黃組:taskCycle };
    const prefix = "rov-survey-v3/";
    const files = new Map();
    const env = {
      TEACHER_PASSWORD:"fixture-password-only",
      TEACHER_SESSION_TOKEN:"fixture-session-token",
      DB:{prepare:sql=>{
        const statement=db.prepare(sql);
        return {
          first:async()=>statement.get(),
          bind:(...args)=>({
            first:async()=>statement.get(...args),
            run:async()=>({meta:{changes:statement.run(...args).changes}}),
          }),
        };
      }},
      BUCKET:{
        put:async(key,body,options)=>{
          if(options?.onlyIf && files.has(key)) return null;
          const row={key,body,customMetadata:options?.customMetadata,uploaded:new Date()};
          files.set(key,row); return row;
        },
        get:async key=>files.get(key)??null,
        head:async key=>files.get(key)??null,
        list:async({prefix})=>({objects:[...files.values()].filter(item=>item.key.startsWith(prefix))}),
        delete:async key=>files.delete(key),
      },
    };
    db.prepare("INSERT INTO activity_session (key,session_number,updated_at) VALUES ('current',1,?)").run("fixture");
    for(const [name,claimant] of [["藍組",student],["黃組",other]])
      db.prepare("INSERT INTO group_progress (group_name,claimant,team_name,members,completed,updated_at) VALUES (?,?,?,?,?,?)")
        .run(name,claimant,"示範組","示範成員",JSON.stringify(taskCycle),"fixture");
    const modules = {
      "cloudflare:workers":{env},
      "../../../lib/groupRoutes":{groupNames:Object.keys(groups),groupTaskSequences:groups,taskCycle},
      "../../../lib/artifactCases":{artifactCaseFor:()=>({zone:1})},
      "../../../lib/rov3d/survey":{hullPhotoCell:"船名",isSurveyPair:(_,cells)=>Array.isArray(cells)&&cells.join(",")==="A2,B2"},
      "../../../lib/rov3d/handoff":{rovEvidencePrefix:prefix},
    };
    const routes = Object.fromEntries(["teacher-login","rov-evidence","check-in"].map(endpoint=>{
      const source = readFileSync(new URL(`../app/api/${endpoint}/route.ts`,import.meta.url),"utf8");
      const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
      const exports={};
      runInNewContext(js,{exports,Response,URL,Uint8Array,TextEncoder,crypto,require:id=>{
        assert.ok(modules[id],id);
        return modules[id];
      }});
      return [endpoint,exports];
    }));
    const origin = "https://classroom.example", backend = "https://worker.example";
    const config={VERCEL_ENV:"production",CLASSROOM_RELAY_ENABLED:"true",CLASSROOM_CANONICAL_ORIGIN:origin,CLASSROOM_BACKEND_ORIGIN:backend};
    const forward = (url,options)=>{
      assert.equal(url.origin,backend);
      return routes[url.pathname.split("/")[2]][options.method](new Request(url,options));
    };
    const call = (path,options={})=>relay(new Request(origin+path,{
      ...options,headers:{...(options.method&&options.method!=="GET"?{origin}:{}),...options.headers},
    }),config,forward);
    const login = await call("/api/teacher-login/",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:env.TEACHER_PASSWORD})});
    assert.equal(login.status,200);
    const cookieHeader=login.headers.get("set-cookie");
    assert.match(cookieHeader,/HttpOnly; Secure; SameSite=Strict/);
    assert.doesNotMatch(cookieHeader,/Domain=/i);
    const cookie=cookieHeader.split(";")[0];
    const evidence={zone:"1",artifactCells:["A2","B2"],photos:["船名","A2","B2"].map(cell=>({cell,png:"data:image/jpeg;base64,/9j/AQ==" }))};
    const evidenceBody=JSON.stringify({group:"藍組",session:1,evidence});
    assert.equal((await call("/api/rov-evidence/",{method:"POST",body:evidenceBody})).status,401);
    assert.equal((await call("/api/rov-evidence/",{method:"POST",headers:{cookie},body:evidenceBody})).status,200);
    const evidencePath="/api/rov-evidence/?group="+encodeURIComponent("藍組")+"&session=1";
    assert.equal((await call(evidencePath,{headers:{"x-group-claimant":other}})).status,404);
    assert.deepEqual((await (await call(evidencePath,{headers:{"x-group-claimant":student}})).json()).evidence,evidence);
    const sandboxPath=evidencePath+"&sandbox=1";
    const sandboxUpload=(claimant, path=sandboxPath)=>call(path,{method:"PUT",headers:{"content-type":"image/jpeg","x-group-claimant":claimant},body:Uint8Array.of(255,216,255,1,255,217)});
    assert.equal((await sandboxUpload(other)).status,403);
    assert.equal((await sandboxUpload(student,sandboxPath.replace("session=1","session=2"))).status,403);
    assert.equal((await sandboxUpload(student)).status,200);
    assert.deepEqual(await (await call(sandboxPath,{headers:{"x-group-claimant":student}})).json(),{saved:true});
    assert.equal((await call(sandboxPath,{headers:{"x-group-claimant":other}})).status,404);
    assert.equal((await call(sandboxPath,{headers:{cookie}})).headers.get("content-type"),"image/jpeg");
    const photoPath="/api/check-in/?session=1&group=1";
    assert.equal((await call(photoPath,{method:"POST",headers:{
      "content-type":"image/jpeg","x-group-claimant":student,"x-check-in-pledge":encodeURIComponent("我們會原地記錄並通報"),
    },body:Uint8Array.of(255,216,255,1,255,217)})).status,200);
    assert.equal((await call(photoPath,{headers:{"x-group-claimant":student}})).status,401);
    const photo=await call(photoPath,{headers:{cookie}});
    assert.equal(photo.status,200);
    assert.equal(photo.headers.get("cache-control"),"private, no-store");
    assert.equal(photo.headers.get("content-type"),"image/jpeg");
  } finally { db.close(); }
});
