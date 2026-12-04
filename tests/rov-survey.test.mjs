import assert from "node:assert/strict";
import { test } from "node:test";
import { rolldown } from "rolldown";

test("each ROV survey checks its area, hull name and the particular artifact photographed", async () => {
  const bundle = await rolldown({input:"lib/rov3d/survey.ts"});
  const { output } = await bundle.generate({format:"es"});
  await bundle.close();
  const { surveys, surveyCells, checkSurvey, evidencePhotos, isEvidenceDistance } = await import("data:text/javascript;base64,"+Buffer.from(output[0].code).toString("base64"));
  assert.equal(new Set(surveys.map(s=>s.ship)).size, 6);
  for (const [index,s] of surveys.entries()) {
    const zone=String(index+1);
    const [photo,other]=s.evidence.map(i=>surveyCells[i]);
    assert.deepEqual(checkSurvey(zone,s.area,s.ship,photo,photo),{recorded:true,area:true,ship:true,cells:true});
    assert.equal(checkSurvey(zone,s.area,s.ship,other,photo).cells,false);
    assert.equal(checkSurvey(zone,s.area,s.ship,photo,"").recorded,false);
    assert.equal(checkSurvey(zone,surveys[(index+1)%6].area,s.ship,photo,photo).area,false);
    assert.equal(checkSurvey(zone,s.area,surveys[(index+1)%6].ship,photo,photo).ship,false);
  }
  assert.equal(checkSurvey("0","","","","").recorded,false);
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
  assert.deepEqual(evidencePhotos(0,record).map(item=>item.png),["first evidence"]);
  record.unshift({zone:1,cell:"船名",png:"hull lettering"});
  assert.deepEqual(evidencePhotos(0,record).map(item=>item.png),["hull lettering","first evidence"]);
  assert.equal(evidencePhotos(1,record).length,0);
});
