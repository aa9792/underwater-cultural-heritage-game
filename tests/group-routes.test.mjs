import assert from "node:assert/strict";
import { test } from "node:test";
import { groupNames, groupTaskSequences, taskCycle } from "../lib/groupRoutes.ts";

test("each of the six groups visits all six tasks exactly once", () => {
  assert.equal(groupNames.length, 6);
  for (const group of groupNames) {
    const route = groupTaskSequences[group];
    assert.equal(route.length, 6, group);
    assert.deepEqual(new Set(route), new Set(taskCycle), group);
  }
});

test("each round assigns each task, including ROV, to one group", () => {
  for (const [round] of taskCycle.entries()) {
    const assignments = groupNames.map(group => groupTaskSequences[group][round]);
    assert.equal(new Set(assignments).size, 6, `round ${round + 1}`);
    assert.equal(assignments.filter(task => task === "rov").length, 1);
  }
  assert.deepEqual(groupTaskSequences.藍組, ["rov", "tools", "artifact", "morse", "image", "heritage"]);
  assert.deepEqual(groupTaskSequences.黃組, ["image", "heritage", "rov", "tools", "artifact", "morse"]);
  assert.deepEqual(groupTaskSequences.紅組, ["morse", "image", "heritage", "rov", "tools", "artifact"]);
  assert.deepEqual(groupTaskSequences.綠組, ["tools", "artifact", "morse", "image", "heritage", "rov"]);
});
