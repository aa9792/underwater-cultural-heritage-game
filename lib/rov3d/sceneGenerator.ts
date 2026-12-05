import * as T from "three";
import { floorDepth, randomSequence, terrain } from "./terrainGenerator";
import { trailFor, wreckLayout } from "./exploration";
import { regions, type Region } from "./regions";

export type SurveyCell = { cell: string; x: number; y: number; z: number; clue?: string };
export const wreckCenter = { x: 0, z: 43 };
export const gridNorth = { x: 0, z: 32 };

export function generateScene(seed: number, evidence: readonly number[], clues: readonly string[], clueCount=4,region:Region=regions[0]) {
  const scene = new T.Scene();
  scene.background = new T.Color("#0d4251");
  scene.fog = new T.FogExp2(region.water,region.fog);
  scene.add(new T.HemisphereLight("#9bd5d6","#2a3028",1.55));
  const sun = new T.DirectionalLight("#86c8ce",1.6);
  sun.position.set(-20,35,14);
  const ground=terrain(seed,region);
  scene.add(sun,ground);
  const layout=wreckLayout(seed);
  const localDepth=(x:number,z:number)=>floorDepth(x+layout.dx,z+layout.dz,seed,region);
  const rng = randomSequence(49+seed);
  const colliders: T.Box3[] = [];
  const steel = new T.MeshStandardMaterial({color:region.wood?"#715638":"#674332",metalness:region.wood?.04:.48,roughness:.84});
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
  const textureFor=(kind:"normal"|"roughness"|"ao")=>{
    const data=new Uint8Array(corrosion.length);
    for(let p=0;p<data.length;p+=4){
      const intensity=corrosion[p];
      const horizontal=corrosion[(p+4)%data.length]-intensity;
      const vertical=corrosion[(p+256)%data.length]-intensity;
      const value=kind==="ao"?130+intensity*.68:155+intensity*.62;
      data.set(kind==="normal"?[128+horizontal*.78,128+vertical*.78,245,255]:[value,value,value,255],p);
    }
    const texture=new T.DataTexture(data,64,64);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;texture.needsUpdate=true;
    return texture;
  };
  steel.normalMap=textureFor("normal");
  steel.normalScale.set(.64,.64);
  steel.roughnessMap=textureFor("roughness");
  steel.aoMap=textureFor("ao");
  steel.side=T.DoubleSide;
  const rust = new T.MeshStandardMaterial({color:"#7d4a32",metalness:.2,roughness:.97});
  const fouling = new T.MeshStandardMaterial({color:"#465148",roughness:1});
  function box(w:number,h:number,l:number,x:number,y:number,z:number,material:T.Material,solid=false) {
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,l),material);
    mesh.position.set(x,y,z);
    scene.add(mesh);
    if(solid) colliders.push(new T.Box3().setFromCenterAndSize(mesh.position,new T.Vector3(w,h,l)));
    return mesh;
  }
  const base = -localDepth(0,43)-region.burial;
  const halfBeam=(u:number)=>.13+(region.wood?3.05:3.7)*Math.pow(Math.max(0,Math.sin(Math.PI*u)),region.wood?.84:.63);
  const deckHeight=(u:number)=>2.45+.65*Math.pow(Math.abs(u-.48)*2,2);
  const surface=(u:number,a:number)=>new T.Vector3(
    Math.sin(a)*halfBeam(u),base+deckHeight(u)-Math.cos(a)*(deckHeight(u)-.12),35+u*20);
  function skin(deck:boolean) {
    const positions:number[]=[], uv:number[]=[], indices:number[]=[];
    const longitudinal=64, transverse=deck?12:24, stride=transverse+1;
    for(let i=0;i<=longitudinal;i++)for(let j=0;j<=transverse;j++){
      const u=i/longitudinal, v=j/transverse;
      const p=deck?new T.Vector3((v*2-1)*halfBeam(u),base+deckHeight(u)+.13*Math.sin(v*Math.PI),35+u*20):surface(u,(v-.5)*Math.PI);
      positions.push(...p.toArray());uv.push(u*13,v*4);
      if(i===longitudinal||j===transverse)continue;
      const breach=u>.33&&u<(region.wood?.67:.57)&&(deck?v>.52:v>.75);
      if(!breach){const n=i*stride+j;indices.push(n,n+stride,n+1,n+1,n+stride,n+stride+1);}
    }
    const geometry=new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    return geometry;
  }
  const hull=new T.Mesh(skin(false),steel);
  scene.add(hull,new T.Mesh(skin(true),steel));
  const wood=new T.MeshStandardMaterial({color:"#47392b",roughness:.96});
  for(let i=0;i<12;i++){
    const u=.09+i*.073;
    const ribPoints=Array.from({length:13},(_,j)=>{
      const p=surface(u,(j/12-.5)*Math.PI);
      p.x*=.91;p.y+=.14;return p;
    });
    scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(ribPoints),16,.11,5,false),wood));
  }
  // A recessed cabin with an open aft doorway and circular portholes.
  const cabin=new T.Shape();
  cabin.moveTo(-1.8,0);cabin.lineTo(-1.8,1.85);
  cabin.quadraticCurveTo(0,2.45,1.8,1.85);
  cabin.lineTo(1.8,0);cabin.lineTo(.55,0);cabin.lineTo(.55,1.4);
  cabin.quadraticCurveTo(0,1.8,-.55,1.4);cabin.lineTo(-.55,0);cabin.closePath();
  const wall=new T.Mesh(new T.ExtrudeGeometry(cabin,{depth:.15,bevelEnabled:false}),steel);
  wall.position.set(0,base+2.7,45);
  scene.add(wall);
  for(const side of [-1,1]){
    box(.13,1.78,3.6,side*1.69,base+3.59,46.8,steel,true);
    const pipe=new T.Mesh(new T.CylinderGeometry(.21,.29,1.5,12),rust);
    pipe.position.set(side*.82,base+5.3,48);pipe.rotation.z=side*.14;scene.add(pipe);
  }
  const roof=new T.Mesh(new T.CylinderGeometry(1,1,3.7,20,1,true,0,Math.PI),steel);
  roof.rotation.set(Math.PI/2,0,Math.PI/2);
  roof.scale.set(1.75,1,.55);
  roof.position.set(0,base+4.48,46.8);scene.add(roof);
  for(let i=0;i<9;i++){
    const u=.10+i*.1;
    const p=surface(u,i%2?1.45:-1.45);
    if(i%2&&i>2&&i<6)continue;
    const growth=new T.Mesh(new T.IcosahedronGeometry(.28+rng()*.28,1),fouling);
    growth.position.copy(p);growth.scale.set(.8,.55,1.6);scene.add(growth);
  }
  for(let i=0;i<9;i++){
    const u=(i+.5)/9, width=halfBeam(u)*.89;
    colliders.push(new T.Box3(new T.Vector3(-width,base,35+i*20/9),new T.Vector3(width,base+deckHeight(u),35+(i+1)*20/9)));
  }
  const anchor=[new T.Vector3(-5,-29.0,36),new T.Vector3(-6,-29.0,37.45),new T.Vector3(-6.95,-29.04,37.65)];
  scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(anchor),18,.10,7,false),rust));
  const eye=new T.Mesh(new T.TorusGeometry(.23,.055,7,16).rotateX(Math.PI/2),rust);
  eye.position.copy(anchor[0]);scene.add(eye);
  const stoneGeometry=region.rockHeight>1.2?new T.CylinderGeometry(.76,1,1.75,6):new T.IcosahedronGeometry(1,1);
  const rockMaterial=new T.MeshStandardMaterial({color:region.rock,roughness:.93});
  const stones=new T.InstancedMesh(stoneGeometry,rockMaterial,1020);
  const dummy=new T.Object3D();
  for(let i=0;i<1020;i++) {
    let x=rng()*198-99-layout.dx, z=rng()*198-99-layout.dz;
    if(Math.abs(x)<7&&z>28&&z<57) x+=x<0?-8:8;
    const size=i<145?.65+rng()*3.8:.045+rng()*.42;
    const y=-localDepth(x,z)+size*.24;
    dummy.position.set(x,y,z);
    dummy.scale.set(size,size*region.rockHeight,size*.84);
    dummy.rotation.set(.4,rng()*6,.45);
    dummy.updateMatrix();
    stones.setMatrixAt(i,dummy.matrix);
    stones.setColorAt(i,new T.Color().setRGB(.61+rng()*.36,.64+rng()*.35,.60+rng()*.32));
    if(i<145) colliders.push(new T.Box3().setFromCenterAndSize(dummy.position,new T.Vector3(size*1.45,size*1.22,size*1.28)));
  }
  scene.add(stones);
  const plants=new T.InstancedMesh(
    new T.PlaneGeometry(.52,1.15,3,3).translate(0,.54,0),
    new T.MeshStandardMaterial({color:"#58694d",roughness:1,side:T.DoubleSide}),100);
  const plantPositions=plants.geometry.attributes.position;
  for(let i=0;i<plantPositions.count;i++){
    const y=plantPositions.getY(i),x=plantPositions.getX(i);
    plantPositions.setXYZ(i,x*(.43+.57*Math.sin(Math.PI*Math.min(1,y/1.2))),y,Math.sin(y*4)*.16);
  }
  plants.geometry.computeVertexNormals();
  const benthos=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshStandardMaterial({color:"#a08f76",roughness:.95}),180);
  for(let i=0;i<180;i++){
    let x=rng()*190-95-layout.dx, z=rng()*190-95-layout.dz;
    if(Math.abs(x)<6&&z>27&&z<56)x+=x<0?-7:7;
    const d=-localDepth(x,z);
    dummy.position.set(x,d+rng()*.052,z);
    dummy.rotation.set(rng()*.7,rng()*Math.PI*2,rng()*.45);
    const size=.07+rng()*.23;
    dummy.scale.set(size,.22*size,size*.69);
    dummy.updateMatrix();benthos.setMatrixAt(i,dummy.matrix);
    benthos.setColorAt(i,new T.Color(i%4===0?"#bdad94":"#716e60"));
    if(i<100){
      const h=.21+rng()*.68;
      dummy.position.y=d-.04;dummy.scale.set(h,h,h);
      dummy.updateMatrix();plants.setMatrixAt(i,dummy.matrix);
      plants.setColorAt(i,new T.Color(i%3===0?"#9a7856":"#7a8565"));
    }
  }
  scene.add(plants,benthos);
  const shadow=new T.Mesh(new T.CircleGeometry(1,48).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:"varying vec2 q; void main(){q=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader:"varying vec2 q; void main(){gl_FragColor=vec4(.01,.025,.023,.32*(1.0-smoothstep(.3,1.0,length(q))));}"
    }));
  shadow.position.set(0,base+.12,43);shadow.scale.set(5.7,1,11.2);scene.add(shadow);
  for(let i=0;i<12;i++) {
    const x=6+rng()*7, z=36+rng()*13;
    box(.22,.16,1+rng()*2,x,-localDepth(x,z)+.09,z,rust,true).rotation.y=rng()*6;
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
  for(const x of [-1.5,-.5,.5,1.5])for(const z of [31,32,33]){
    const bottom=-localDepth(x,z);
    box(.043,gy-bottom+.10,.043,x,(gy+bottom+.10)/2,z,rust);
  }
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
  const shift=new T.Vector3(layout.dx,0,layout.dz);
  for(const object of scene.children) {
    if(object!==ground&&object!==sun&&!(object instanceof T.HemisphereLight)) object.position.add(shift);
  }
  colliders.forEach(box=>box.translate(shift));
  cells.forEach(cell=>{cell.x+=layout.dx;cell.z+=layout.dz;});
  const trail=trailFor(seed,clueCount).map((item,index)=>{
    const y=-floorDepth(item.x,item.z,seed,region)+.24;
    const shape=index===2 ? new T.TorusGeometry(.56,.13,7,18).rotateX(Math.PI/2)
      : index===1 ? new T.CylinderGeometry(.15,.23,2.2,7).rotateZ(Math.PI/2)
      : new T.IcosahedronGeometry(.48+index*.25,0).scale(1,.46,1.5);
    const mesh=new T.Mesh(shape,index===2?artifact:index===1?wood:rust);
    mesh.position.set(item.x,y,item.z);mesh.rotation.y=index*.97;
    scene.add(mesh);
    return {...item,y};
  });
  const lettering = [
    { side:-1, u:.24, angle:1.28 },
    { side:1, u:.77, angle:1.28 },
    { side:-1, u:.72, angle:1.23 },
    { side:1, u:.25, angle:1.25 },
    { side:-1, u:.46, angle:1.31 },
    { side:1, u:.83, angle:1.25 },
  ];
  function nameSide(index:number){return (lettering[index]??lettering[0]).side;}
  function nameSurface(u:number,v:number,index=0){
    const {side,u:mid,angle}=lettering[index]??lettering[0];
    const p=surface(mid+(u-.5)*.16*side,side*(angle+(v-.5)*.37));
    p.x+=layout.dx+side*.045;p.z+=layout.dz;
    return p;
  }
  return {scene,cells,colliders,trail,layout,ground,nameSurface,nameSide};
}
