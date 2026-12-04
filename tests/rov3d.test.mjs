import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import { Raycaster, Vector3 } from "three";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(["./terrainGenerator","./exploration"].includes(specifier) ? specifier+".ts" : specifier, context);
  },
});
const { generateScene } = await import("../lib/rov3d/sceneGenerator.ts");
const { floorDepth } = await import("../lib/rov3d/terrainGenerator.ts");
const { wreckLayout } = await import("../lib/rov3d/exploration.ts");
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
  for(let zone=0; zone<6; zone++) {
    const {scene, cells}=generateScene(zone, [1, 4], ["線索一", "線索二"]);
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
