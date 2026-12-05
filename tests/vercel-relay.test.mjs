import test from "node:test";
import assert from "node:assert/strict";
import { relay } from "../api/[endpoint].mjs";

const origin = "https://class.vercel.app";
const backend = "https://worker.example";
const prod = { VERCEL_ENV:"production", CLASSROOM_RELAY_ENABLED:"true",
  CLASSROOM_CANONICAL_ORIGIN:origin, CLASSROOM_BACKEND_ORIGIN:backend };
const request = (path,options) => new Request(origin+path,options);
const blocked = () => assert.fail("Unexpected upstream request");

test("previews and unconfigured deployments cannot reach the classroom", async () => {
  assert.equal((await relay(request("/api/session/"),{},blocked)).status,503);
  assert.equal((await relay(request("/api/session/"),{...prod,VERCEL_ENV:"preview"},blocked)).status,503);
  assert.equal((await relay(request("/api/other/"),prod,blocked)).status,404);
  assert.equal((await relay(request("/api/session/",{method:"POST",headers:{origin:"https://elsewhere.example"}}),prod,blocked)).status,403);
});

test("only the approved independent production host enables the real connection", async () => {
  const approved = "underwater-cultural-heritage-game.vercel.app";
  const isolated = {VERCEL_ENV:"production",VERCEL_PROJECT_PRODUCTION_URL:approved};
  const url = new Request(`https://${approved}/api/session/`);
  assert.equal((await relay(url,{...isolated,VERCEL_ENV:"preview"},blocked)).status,503);
  assert.equal((await relay(url,{...isolated,CLASSROOM_RELAY_ENABLED:"false"},blocked)).status,503);
  assert.equal((await relay(url,{...isolated,VERCEL_PROJECT_PRODUCTION_URL:"another-project.vercel.app"},blocked)).status,503);
  assert.equal((await relay(request("/api/session/"),isolated,blocked)).status,503);
  const response = await relay(url,isolated,(upstream)=>{
    assert.equal(upstream.href,"https://underwater-archive-mission.janejane87925186.chatgpt.site/api/session/");
    return new Response("{}");
  });
  assert.equal(response.status,200);
});

test("photo and group authorization stays with the upstream; no public cache", async () => {
  const response = await relay(request("/api/rov-evidence/?group=A&session=3",{headers:{
    "x-group-claimant":"test-id", cookie:"teacher_session=fixture; other=ignore"
  }}),prod,(url,options)=>{
    assert.equal(url.href, backend+"/api/rov-evidence/?group=A&session=3");
    assert.equal(options.headers.get("x-group-claimant"),"test-id");
    assert.equal(options.headers.get("cookie"),"teacher_session=fixture");
    return Response.json({error:"not your group"},{status:404,headers:{"Cache-Control":"public, max-age=3600"}});
  });
  assert.equal(response.status,404);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  const photo = await relay(request("/api/check-in/"),prod,()=>Response.json({error:"login"},{status:401}));
  assert.equal(photo.status,401);
});

test("same-origin photo uploads forward pledge, cross-origin writes and large requests are blocked", async () => {
  const options = {method:"POST",headers:{origin,"x-check-in-pledge":"fixture","content-type":"image/jpeg"},body:new Uint8Array([1,2])};
  assert.equal((await relay(request("/api/check-in/",options),prod,(url,{headers,body})=>{
    assert.equal(headers.get("origin"),backend);
    assert.equal(headers.get("x-check-in-pledge"),"fixture");
    assert.deepEqual([...body],[1,2]);
    return Response.json({ok:true});
  })).status,200);
  assert.equal((await relay(request("/api/check-in/",{...options,body:new Uint8Array(1_000_001)}),prod,blocked)).status,413);
});
