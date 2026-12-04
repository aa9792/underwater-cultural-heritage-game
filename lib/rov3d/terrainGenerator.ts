import * as T from "three";

export function floorDepth(x: number, z: number, seed: number) {
  const siteBlend=Math.min(1,Math.max(0,(Math.hypot(x,z-36)-9)/12));
  return 30 - .38 * Math.sin(x * .17 + seed) - .32 * Math.cos(z * .21)
    + siteBlend*(.65*Math.sin(x*.28+Math.cos(z*.19)*1.7)+.40*Math.cos(z*.34+x*.17));
}

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function terrain(seed: number) {
  const g = new T.PlaneGeometry(100, 100, 128, 128).rotateX(-Math.PI / 2).translate(0,0,42);
  const p = g.attributes.position;
  const rng = randomSequence(seed + 1);
  const colors: number[] = [];
  const sand = new T.Color("#938477"), gravel = new T.Color("#424e48");
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), z=p.getZ(i);
    p.setY(i,-floorDepth(x,z,seed));
    const color=sand.clone().lerp(gravel, .53 + .23*Math.sin(x*.21+Math.cos(z*.24)*1.4)+rng()*.19);
    colors.push(color.r,color.g,color.b);
  }
  g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.94}));
}
