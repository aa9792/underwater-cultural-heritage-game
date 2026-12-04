import * as T from "three";
import { floorDepth, randomSequence, terrain } from "./terrainGenerator";

export type SurveyCell = { cell: string; x: number; y: number; z: number; clue?: string };
export const wreckCenter = { x: 0, z: 43 };
export const gridNorth = { x: 0, z: 32 };

export function generateScene(seed: number, evidence: readonly number[], clues: readonly string[]) {
  const scene = new T.Scene();
  scene.background = new T.Color("#0d4251");
  scene.fog = new T.FogExp2("#0d4251",.049);
  scene.add(new T.HemisphereLight("#9bd5d6","#2a3028",1.55));
  const sun = new T.DirectionalLight("#86c8ce",1.6);
  sun.position.set(-20,35,14);
  scene.add(sun,terrain(seed));
  const rng = randomSequence(49+seed);
  const colliders: T.Box3[] = [];
  const steel = new T.MeshStandardMaterial({color:"#674332",metalness:.48,roughness:.84});
  const corrosion = new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const p=(y*64+x)*4;
    const v=.54+.19*Math.sin(x*.58+Math.cos(y*.31)*3)+rng()*.26;
    corrosion.set([Math.round(219*v),Math.round(170*v),Math.round(130*v),255],p);
  }
  const hullTexture=new T.DataTexture(corrosion,64,64);
  hullTexture.wrapS=hullTexture.wrapT=T.RepeatWrapping;
  hullTexture.colorSpace=T.SRGBColorSpace;
  hullTexture.magFilter=T.LinearFilter;
  hullTexture.minFilter=T.LinearMipmapLinearFilter;
  hullTexture.generateMipmaps=true;
  hullTexture.needsUpdate=true;
  steel.map=hullTexture;
  const rust = new T.MeshStandardMaterial({color:"#7d4a32",metalness:.2,roughness:.97});
  const fouling = new T.MeshStandardMaterial({color:"#465148",roughness:1});
  function box(w:number,h:number,l:number,x:number,y:number,z:number,material:T.Material,solid=false) {
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,l),material);
    mesh.position.set(x,y,z);
    scene.add(mesh);
    if(solid) colliders.push(new T.Box3().setFromCenterAndSize(mesh.position,new T.Vector3(w,h,l)));
    return mesh;
  }
  const base = -floorDepth(0,43,seed);
  // Closed tapered hull below the deck, with a broken starboard bulwark above it.
  const outline = new T.Shape();
  outline.moveTo(-3,-8); outline.lineTo(3,-8); outline.lineTo(4,4);
  outline.lineTo(2.6,9); outline.lineTo(0,12); outline.lineTo(-2.6,9);
  outline.lineTo(-4,4); outline.closePath();
  const hullGeometry = new T.ExtrudeGeometry(outline,{depth:2.35,bevelEnabled:true,bevelSize:.33,bevelThickness:.26,bevelSegments:1});
  hullGeometry.rotateX(Math.PI/2);
  const hull = new T.Mesh(hullGeometry,steel);
  hull.position.set(0,base+2.4,43);
  scene.add(hull);
  colliders.push(new T.Box3(new T.Vector3(-4,base,35),new T.Vector3(4,base+2.5,51)));
  colliders.push(new T.Box3(new T.Vector3(-2.6,base,51),new T.Vector3(2.6,base+2.5,55)));
  box(6.7,.24,14,0,base+2.53,43,rust);
  box(4,.24,5,0,base+5.25,45,steel,true);
  for(const side of [-1,1]) {
    for(let j=0;j<8;j++) {
      if(side===1&&(j===2||j===3))continue;
      box(.17, j===4?.52:1.05, 1.8,side*3.38,base+2.95,36+j*1.85,steel,true);
    }
    box(.24,2.6,5,side*1.9,base+3.9,45,steel,true);
  }
  box(3.8,2.6,.24,0,base+3.9,47.5,rust,true);
  box(.3,3,.3,-1.2,base+5.9,46,steel,true);
  for(let i=0;i<12;i++) {
    const z=35+rng()*17;
    box(.09,.10,.3+rng()*1.7,(i%2?-1:1)*3.38,base+2.7+rng()*.55,z,fouling);
  }
  const stoneGeometry=new T.IcosahedronGeometry(1,1);
  const rockMaterial=new T.MeshStandardMaterial({color:"#5f665d",roughness:.93});
  const stones=new T.InstancedMesh(stoneGeometry,rockMaterial,470);
  const dummy=new T.Object3D();
  for(let i=0;i<470;i++) {
    let x=rng()*96-48, z=rng()*96-6;
    if(Math.abs(x)<7&&z>28&&z<57) x+=x<0?-8:8;
    const size=i<58?.5+rng()*1.3:.035+rng()*.21;
    const y=-floorDepth(x,z,seed)+size*.24;
    dummy.position.set(x,y,z);
    dummy.scale.set(size,size*.68,size*.84);
    dummy.rotation.set(.4,rng()*6,.45);
    dummy.updateMatrix();
    stones.setMatrixAt(i,dummy.matrix);
    stones.setColorAt(i,new T.Color().setRGB(.61+rng()*.36,.64+rng()*.35,.60+rng()*.32));
    if(i<58) colliders.push(new T.Box3().setFromCenterAndSize(dummy.position,new T.Vector3(size*1.45,size*1.22,size*1.28)));
  }
  scene.add(stones);
  for(let i=0;i<12;i++) {
    const x=6+rng()*7, z=36+rng()*13;
    box(.22,.16,1+rng()*2,x,-floorDepth(x,z,seed)+.09,z,rust,true).rotation.y=rng()*6;
  }
  const ropePoints=Array.from({length:17},(_,i)=>new T.Vector3(-7+i*.36,-29.35+Math.sin(i*.67)*.17,35+Math.sin(i*.39)*.6));
  const rope = new T.TubeGeometry(new T.CatmullRomCurve3(ropePoints),32,.036,5,false);
  scene.add(new T.Mesh(rope,new T.MeshStandardMaterial({color:"#645e45",roughness:1})));
  const net: T.Vector3[]=[];
  for(let i=0;i<=10;i++) {
    net.push(new T.Vector3(7+i*.20,-29.0,46),new T.Vector3(7+i*.20,-29.55,48));
    net.push(new T.Vector3(7,-29.0-i*.055,46+i*.2),new T.Vector3(9,-29.0-i*.055,46+i*.2));
  }
  scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(net),new T.LineBasicMaterial({color:"#435e51"})));
  const frame=new T.MeshStandardMaterial({color:"#c1bba2",roughness:.88});
  const artifact=new T.MeshStandardMaterial({color:"#98664a",roughness:.8});
  const cells:SurveyCell[]=[];
  const gy=-29.24;
  for(let i=0;i<4;i++) box(.034,.035,2,i-1.5,gy,32,frame);
  for(let i=0;i<3;i++) box(3,.035,.034,0,gy,31+i,frame);
  for(let i=0;i<6;i++) {
    const x=i%3-1, z=i<3?32.5:31.5;
    const index=evidence.indexOf(i);
    const clue=index>=0?clues[index]:undefined;
    cells.push({cell:(i<3?"A":"B")+(i%3+1),x,y:gy,z,clue});
    if(clue) {
      const form = index===0
        ? new T.LatheGeometry([new T.Vector2(.06,0),new T.Vector2(.13,.03),new T.Vector2(.17,.15),new T.Vector2(.10,.24),new T.Vector2(.13,.28)],14)
        : new T.TorusGeometry(.12,.035,5,13).rotateX(Math.PI/2);
      const find = new T.Mesh(form,artifact);
      find.position.set(x,gy+.05,z);
      scene.add(find);
    }
  }
  return {scene,cells,colliders};
}
