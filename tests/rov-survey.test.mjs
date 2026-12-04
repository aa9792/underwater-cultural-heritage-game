import assert from "node:assert/strict";
import { test } from "node:test";
import { rolldown } from "rolldown";

test("each ROV survey checks its own area, hull name and unordered evidence pair", async () => {
  const bundle = await rolldown({input:"lib/rov3d/survey.ts"});
  const { output } = await bundle.generate({format:"es"});
  await bundle.close();
  const { surveys, surveyCells, checkSurvey, evidencePhotos, isEvidenceDistance } = await import("data:text/javascript;base64,"+Buffer.from(output[0].code).toString("base64"));
  assert.equal(new Set(surveys.map(s=>s.ship)).size, 6);
  for (const [index,s] of surveys.entries()) {
    const zone=String(index+1);
    const picked=s.evidence.map(i=>surveyCells[i]).reverse();
    assert.deepEqual(checkSurvey(zone,s.area,s.ship,picked),{recorded:true,area:true,ship:true,cells:true});
    assert.equal(checkSurvey(zone,s.area,s.ship,[picked[0],picked[0]]).cells,false);
    assert.equal(checkSurvey(zone,surveys[(index+1)%6].area,s.ship,picked).area,false);
    assert.equal(checkSurvey(zone,s.area,surveys[(index+1)%6].ship,picked).ship,false);
  }
  assert.equal(checkSurvey("0","","",[]).recorded,false);
  assert.equal(isEvidenceDistance(12),true);
  assert.equal(isEvidenceDistance(12.1),false);
  assert.equal(isEvidenceDistance(1.49),false);
  const record = [
    { zone:1, cell:"航拍", png:"latest" },
    { zone:2, cell:"A2", png:"other region" },
    { zone:1, cell:"A2", png:"first evidence" },
    { zone:1, cell:"B2", png:"second evidence" },
    { zone:1, cell:"A2", png:"duplicate" },
  ];
  assert.deepEqual(evidencePhotos(0,record).map(item=>item.png),["first evidence","second evidence"]);
  assert.equal(evidencePhotos(1,record).length,0);
});
