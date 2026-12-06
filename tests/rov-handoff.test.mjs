import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("ROV evidence is assigned once and read only by its own group in the current session", () => {
  const db=new DatabaseSync(":memory:");
  try {
    for(const name of ["0000_absurd_master_chief","0001_loose_cassandra_nova","0002_slow_tyger_tiger","0003_dear_magik"])
      db.exec(readFileSync(new URL(`../drizzle/${name}.sql`,import.meta.url),"utf8"));
    const route=readFileSync(new URL("../app/api/rov-evidence/route.ts",import.meta.url),"utf8");
    const queries=Array.from(route.matchAll(/\.prepare\(`([\s\S]*?)`\)/g),match=>match[1]);
    const readSql=queries.find(sql=>sql.includes("SELECT rov_evidence AS evidence"));
    const sendSql=queries.find(sql=>sql.includes("UPDATE group_progress SET rov_evidence"));
    const read=db.prepare(readSql),send=db.prepare(sendSql);
    db.exec("INSERT INTO activity_session VALUES ('current',1,'now'); INSERT INTO group_progress (group_name,claimant,updated_at) VALUES ('藍組','A','now'),('紫組','B','now');");
    const assign=(key,group,session)=>send.run(key,group,"rov-survey-v3/%",session).changes;
    assert.equal(assign("object","紅組",1),0);
    assert.equal(assign("wrong session","藍組",2),0);
    db.exec("UPDATE group_progress SET rov_evidence='rov-evidence/legacy.json' WHERE group_name='藍組'");
    assert.equal(assign("rov-survey-v3/blue.json","藍組",1),1);
    assert.equal(assign("rov-survey-v3/overwrite.json","藍組",1),0);
    assert.equal(read.get("藍組","A",1).evidence,"rov-survey-v3/blue.json");
    assert.equal(read.get("藍組","B",1),undefined);
    assert.equal(read.get("紫組","B",1).evidence,"");
    db.exec("UPDATE activity_session SET session_number=2; DELETE FROM group_progress;");
    assert.equal(read.get("藍組","A",1),undefined);
  } finally {db.close();}
});
