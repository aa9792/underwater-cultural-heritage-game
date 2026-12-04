import * as T from "three";
import { wreckLayout } from "./exploration";
import { regions, type Region } from "./regions";

export function floorDepth(x: number, z: number, seed: number,region:Region=regions[0]) {
  const site=wreckLayout(seed);
  const blend=T.MathUtils.smoothstep(Math.hypot(x-site.x,z-site.z+5),13,26);
  const low=Math.sin(x*.037+seed*.67)*Math.cos(z*.041-seed*.32)*2.6;
  const medium=Math.sin(x*.13+Math.sin(z*.092)*2)*.93+Math.cos(z*.17+x*.11)*.77;
  const high=Math.sin(x*.85+z*.45)*Math.cos(z*.66-x*.51)*.25;
  const canyon=Math.exp(-Math.pow((x-18*Math.sin(z*.028+seed*.18))/9,2))*3.3;
  const edge=Math.max(Math.abs(x),Math.abs(z))+.75*Math.sin(x*.11+z*.13);
  const ridge=T.MathUtils.smoothstep(edge,99,119)*31;
  return Math.max(.25,30+blend*((low+medium+high)*region.relief+canyon*region.canyon)-ridge);
}

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function terrain(seed: number,region:Region=regions[0]) {
  const g = new T.PlaneGeometry(248, 248, 176, 176).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const rng = randomSequence(seed + 1);
  const colors: number[] = [];
  const sand = new T.Color(region.sand), gravel = new T.Color(region.gravel);
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), z=p.getZ(i);
    p.setY(i,-floorDepth(x,z,seed,region));
    const runoff=Math.sin(x*.048+Math.cos(z*.041)*2+seed);
    const color=sand.clone().lerp(gravel, .46 + .20*runoff + .18*Math.sin(x*.21+Math.cos(z*.24)*1.4)+rng()*.14);
    colors.push(color.r,color.g,color.b);
  }
  g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.94}));
}
