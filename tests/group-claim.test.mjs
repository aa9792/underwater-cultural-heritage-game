import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("one device per color and one color per device, with an atomic session guard", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const name of ["0000_absurd_master_chief", "0001_loose_cassandra_nova", "0002_slow_tyger_tiger"]) {
      db.exec(readFileSync(new URL(`../drizzle/${name}.sql`, import.meta.url), "utf8"));
    }
    const route = readFileSync(new URL("../app/api/progress/route.ts", import.meta.url), "utf8");
    const [claimSql, updateSql] = Array.from(route.matchAll(/\.prepare\(`([\s\S]*?)`\)/g), match => match[1]);
    db.exec("INSERT INTO activity_session VALUES ('current', 1, 'now')");
    const reserve = db.prepare(claimSql);
    const save = db.prepare(updateSql);
    const claim = (group, device, session = 1) => reserve.run(group, device, "now", session, device, group).changes;
    assert.equal(claim("藍組", "A"), 1);
    assert.equal(claim("藍組", "B"), 0);
    assert.equal(claim("藍組", "A"), 1);
    assert.equal(claim("黃組", "A"), 0);
    assert.equal(claim("黃組", "B"), 1);
    assert.equal(save.run("錯組", "", "now", '["tools"]', "藍組", "B", 1).changes, 0);
    assert.equal(save.run("藍鯨", "", "now", '["tools"]', "藍組", "A", 1).changes, 1);
    assert.equal(save.run("藍鯨", "", "now", '["rov"]', "藍組", "A", 1).changes, 1);
    assert.deepEqual(JSON.parse(db.prepare("SELECT completed FROM group_progress WHERE group_name = '藍組'").get().completed).sort(), ["rov","tools"]);
    db.exec("UPDATE activity_session SET session_number = 2; DELETE FROM group_progress;");
    assert.equal(claim("藍組", "A"), 0);
    assert.equal(claim("藍組", "B", 2), 1);
    assert.equal(save.run("舊場次", "", "now", '[]', "藍組", "B", 1).changes, 0);
  } finally {
    db.close();
  }
});
