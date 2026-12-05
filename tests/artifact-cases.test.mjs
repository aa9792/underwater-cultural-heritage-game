import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { groupNames } from "../lib/groupRoutes.ts";
import { surveys } from "../lib/rov3d/survey.ts";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(["./groupRoutes","./rov3d/survey"].includes(specifier) ? specifier+".ts" : specifier, context);
  },
});
const { artifactCaseFor } = await import("../lib/artifactCases.ts");
hook.deregister();

test("each session assigns six distinct cases with stable clues and four distinct choices", () => {
  const schedules = new Set();
  for (let session = 1; session <= 40; session++) {
    const assignments = groupNames.map(group => artifactCaseFor(session, group));
    assert.equal(new Set(assignments.map(item => item.ship)).size, 6);
    schedules.add(assignments.map(item => item.id).join(","));
    assignments.forEach((item, i) => {
      assert.deepEqual(item, artifactCaseFor(session, groupNames[i]));
      assert.equal(item.options.length, 4);
      assert.equal(new Set(item.options).size, 4);
      assert.ok(item.options.includes(item.ship));
      assert.equal(item.ship, surveys[item.zone-1].ship);
      assert.equal(item.area, surveys[item.zone-1].area);
      assert.ok(item.clues.length >= 2);
      assert.notEqual(item.answerKey, artifactCaseFor(session+1, groupNames[i]).answerKey);
    });
  }
  assert.ok(schedules.size > 1);
  assert.equal(artifactCaseFor(null, "藍組"), null);
  assert.equal(artifactCaseFor(1, ""), null);
});

test("existing delivered ROV photos anchor their own matching case", () => {
  for (const group of groupNames) {
    for (const [i,survey] of surveys.entries()) {
      const item=artifactCaseFor(5,group,String(i+1));
      assert.equal(item.ship,survey.ship);
      assert.equal(item.area,survey.area);
      assert.ok(item.options.includes(survey.ship));
    }
  }
});
