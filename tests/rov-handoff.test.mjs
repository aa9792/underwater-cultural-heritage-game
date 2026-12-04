import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { flightProfiles } from "../lib/rov3d/handoff.ts";

test("ROV evidence is assigned once and read only by its own group in the current session", () => {
  const db=new DatabaseSync(":memory:");
  try {
    for(const name of ["0000_absurd_master_chief","0001_loose_cassandra_nova","0002_slow_tyger_tiger","0003_dear_magik"])
      db.exec(readFileSync(new URL(`../drizzle/${name}.sql`,import.meta.url),"utf8"));
    const route=readFileSync(new URL("../app/api/rov-evidence/route.ts",import.meta.url),"utf8");
    const [readSql,sendSql]=Array.from(route.matchAll(/\.prepare\(`([\s\S]*?)`\)/g),match=>match[1]);
    const read=db.prepare(readSql),send=db.prepare(sendSql);
    db.exec("INSERT INTO activity_session VALUES ('current',1,'now'); INSERT INTO group_progress (group_name,claimant,updated_at) VALUES ('藍組','A','now'),('紫組','B','now');");
    assert.equal(send.run("object","紅組",1).changes,0);
    assert.equal(send.run("wrong session","藍組",2).changes,0);
    assert.equal(send.run("blue object","藍組",1).changes,1);
    assert.equal(send.run("overwrite","藍組",1).changes,0);
    assert.equal(read.get("藍組","A",1).evidence,"blue object");
    assert.equal(read.get("藍組","B",1),undefined);
    assert.equal(read.get("紫組","B",1).evidence,"");
    db.exec("UPDATE activity_session SET session_number=2; DELETE FROM group_progress;");
    assert.equal(read.get("藍組","A",1),undefined);
  } finally {db.close();}
});

test("precision mode reduces translation, vertical movement, turn rate and current drift",()=>{
  for(const key of ["travel","vertical","turn","current"]) assert.ok(flightProfiles.precision[key]<flightProfiles.cruise[key]);
  assert.ok(flightProfiles.cruise.travel>4.6);
});
