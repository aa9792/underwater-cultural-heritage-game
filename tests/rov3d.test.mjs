import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import { Raycaster, Vector3 } from "three";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(["./terrainGenerator","./exploration","./regions"].includes(specifier) ? specifier+".ts" : specifier, context);
  },
});
const { generateScene } = await import("../lib/rov3d/sceneGenerator.ts");
const { floorDepth } = await import("../lib/rov3d/terrainGenerator.ts");
const { wreckLayout } = await import("../lib/rov3d/exploration.ts");
const { regions } = await import("../lib/rov3d/regions.ts");
const { surveys } = await import("../lib/rov3d/survey.ts");
const { scanSonar } = await import("../lib/rov3d/sonar.ts");
const { createSchool } = await import("../lib/rov3d/fishSchool.ts");
hook.deregister();

test("covers the 200 m survey area with a continuous slope and six-cell stern grid", () => {
  const { ground, layout, trail, cells, colliders } = generateScene(0, [1, 4], ["木板", "銅件"]);
  assert.ok(ground.geometry.parameters.width > 200);
  assert.ok(layout.distance >= 80 && layout.distance <= 120);
  assert.notDeepEqual(wreckLayout(0),wreckLayout(1));
  assert.equal(trail.length,4);
  assert.ok(floorDepth(99,0,0)>floorDepth(117,0,0));
  for(let z=-100;z<=100;z+=5) for(let x=-100;x<=100;x+=5)
    assert.ok(Math.abs(floorDepth(x,z,0)-floorDepth(x+.01,z,0))<.1);
  assert.deepEqual(cells.map(cell => cell.cell), ["A1", "A2", "A3", "B1", "B2", "B3"]);
  assert.deepEqual(cells.filter(cell => cell.clue).map(cell => cell.cell), ["A2", "B2"]);
  assert.equal(cells[1].x - cells[0].x, 1);
  assert.equal(cells[0].z - cells[3].z, 1);
  assert.ok(colliders.some(box => box.containsPoint(new Vector3(layout.x,-29,layout.z))));
  assert.ok(colliders.every(box => !box.containsPoint(new Vector3(0, 0, 0))));
});

test("both evidence cells are reachable by a camera ray from outside the wreck", () => {
  for(const [zone,mission] of surveys.entries()) {
    const {scene, cells,ground}=generateScene(mission.seed, mission.evidence, mission.clues,4,regions[mission.profile]);
    assert.ok(ground.geometry.parameters.width>=200);
    scene.updateMatrixWorld(true);
    for(const cell of cells.filter(cell=>cell.clue)) {
      const origin=new Vector3(cell.x,-27.3,cell.z-6);
      const target=new Vector3(cell.x,cell.y+.1,cell.z);
      const direction=target.clone().sub(origin).normalize();
      const distance=origin.distanceTo(target);
      const hit=new Raycaster(origin,direction).intersectObjects(scene.children,true)[0];
      assert.ok(distance>=2&&distance<=9);
      assert.ok(!hit||hit.distance>=distance-.32,`Zone ${zone}, ${cell.cell} is obstructed`);
    }
  }
});

test("weathered lettering is reachable from outside the hull on its painted side", () => {
  const sites=surveys.map(mission=>[mission.seed,regions[mission.profile]]);
  const placements=new Set();
  for (const [i,[seed,region]] of sites.entries()) {
    const {scene,nameSurface,nameSide,layout,colliders}=generateScene(seed,[1,4],["線索一","線索二"],4,region);
    scene.updateMatrixWorld(true);
    const target=nameSurface(.5,.5,i);
    placements.add(`${nameSide(i)}:${(target.z-layout.dz).toFixed(1)}`);
    const offsets=[3,4.5,6].flatMap(x=>[.6,1.25,1.8].flatMap(y=>[-2,-1,0,1,2].map(z=>new Vector3(nameSide(i)*x,y,z))));
    assert.ok(offsets.some(offset=>{
      const origin=target.clone().add(offset);
      const direction=target.clone().sub(origin).normalize();
      const hit=new Raycaster(origin,direction).intersectObjects(scene.children,true)[0];
      return !colliders.some(box=>box.distanceToPoint(origin)<.65) && (!hit||hit.distance>=origin.distanceTo(target)-.12);
    }),region.name);
  }
  assert.equal(placements.size,sites.length);
});

test("sonar respects trace distance, scan limits, and attenuation",()=>{
  const trace=angle=>angle<-.2?12:angle>.2?40:null;
  const near=scanSonar(25,trace),far=scanSonar(50,trace);
  assert.ok(near.length&&near.every(e=>e.distance===12));
  assert.ok(far.some(e=>e.distance===40));
  assert.ok(far.find(e=>e.distance===12).strength>far.find(e=>e.distance===40).strength);
});

test("fish cruise speed is time-based and schools start in distinct areas",()=>{
  const school=createSchool(()=>50,{x:75,z:20});
  const start=school(0,0);
  assert.ok(start.some(f=>f.position.x<0));
  const maxima=[0,0,0];
  for(let i=0;i<3600;i++)for(const f of school(1/60,i*1000/60)) maxima[f.pod]=Math.max(maxima[f.pod],f.velocity.length());
  assert.ok(maxima[1]>maxima[0]&&maxima[0]>maxima[2]);
  assert.ok(maxima[1]<1.51);
});
