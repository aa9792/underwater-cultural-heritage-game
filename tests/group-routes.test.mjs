import assert from "node:assert/strict";
import { test } from "node:test";
import { groupNames, groupRoundSchedules, groupRoutes, groupTaskSequences, roundNumbers, taskCycle } from "../lib/groupRoutes.ts";

test("each of the six groups visits all six tasks exactly once", () => {
  assert.equal(groupNames.length, 6);
  for (const group of groupNames) {
    const route = groupTaskSequences[group];
    assert.equal(route.length, 6, group);
    assert.deepEqual(new Set(route), new Set(taskCycle), group);
    assert.equal(route.indexOf("artifact"),route.indexOf("rov")+1,group);
    const schedule=groupRoundSchedules[group];
    const rovRound=groupRoutes[group].rovRound;
    assert.equal(schedule.length,7);
    assert.equal(schedule[rovRound-1],"rov");
    assert.equal(schedule[rovRound],"artifact");
    assert.equal(schedule.filter(slot=>slot==="review").length,1);
  }
});

test("the seven physical rounds have no station conflicts", () => {
  for (const round of roundNumbers) {
    const assignments = groupNames.map(group => groupRoundSchedules[group][round-1]);
    assert.equal(new Set(assignments).size, 6, `round ${round}`);
    assert.equal(assignments.filter(task => task === "rov").length, round===7?0:1);
    assert.equal(assignments.filter(task => task === "artifact").length, round===1?0:1);
  }
});
