import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { generateScene } from "../../lib/rov3d/sceneGenerator";

export type Pose = { x:number; z:number; depth:number; yaw:number };
export type Fish = { x:number; y:number; z:number };

export function createRovWorld(canvas: HTMLCanvasElement, zone:number, evidence:readonly number[], clues:readonly string[], modelUrl?:string) {
  const renderer=new T.WebGLRenderer({canvas, antialias:true, preserveDrawingBuffer:true, powerPreference:"high-performance"});
  renderer.setPixelRatio(1);
  renderer.setSize(960,520,false);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  const {scene,cells,colliders}=generateScene(zone,evidence,clues);
  const map=new T.Group();
  // Navigation coordinates increase northward. WebGL camera looks down -Z.
  for(const item of [...scene.children]) map.add(item);
  map.scale.z=-1;
  scene.add(map);
  function marker(text:string,x:number,y:number,z:number,scale:number) {
    const label=document.createElement("canvas");
    label.width=128;label.height=64;
    const ink=label.getContext("2d");
    if(!ink)return;
    ink.fillStyle="#142828";ink.fillRect(0,0,128,64);
    ink.font="bold 42px sans-serif";ink.textAlign="center";ink.textBaseline="middle";
    ink.fillStyle="#e2d9b9";ink.fillText(text,64,32);
    const texture=new T.CanvasTexture(label);
    texture.colorSpace=T.SRGBColorSpace;
    const sign=new T.Sprite(new T.SpriteMaterial({map:texture}));
    sign.position.set(x,y,-z);
    sign.scale.set(scale,scale*.5,1);
    scene.add(sign);
  }
  for(const cell of cells)marker(cell.cell,cell.x-.30,cell.y+.11,cell.z-.28,.32);
  marker("N ↑",0,-28.98,33.15,.62);
  const camera=new T.PerspectiveCamera(56,960/520,.12,95);
  const target=new T.Vector3();
  const lamp=new T.SpotLight("#d5efe3",140,24,.47,.65,1.6);
  scene.add(lamp,lamp.target);
  const fishBody=new T.SphereGeometry(1,8,6).scale(.34,.085,.10);
  const fishMaterial=new T.MeshStandardMaterial({color:"#8b9c92",metalness:.35,roughness:.67});
  const school=new T.InstancedMesh(fishBody,fishMaterial,22);
  school.frustumCulled=false;
  map.add(school);
  const dust=new Float32Array(450*3);
  for(let i=0;i<dust.length;i+=3) {
    dust[i]=Math.sin(i*73.71)*48;
    dust[i+1]=-30*(.5+.5*Math.sin(i*12.39));
    dust[i+2]=42+Math.cos(i*41.33)*48;
  }
  const particles=new T.Points(new T.BufferGeometry().setAttribute("position",new T.BufferAttribute(dust,3)),
    new T.PointsMaterial({color:"#b7d6cb",size:.034,transparent:true,opacity:.47,depthWrite:false}));
  map.add(particles);
  const dummy=new T.Object3D();
  const sample=new T.Vector3();
  const point=new T.Vector3();
  const raycaster=new T.Raycaster();
  let disposed=false;
  const background=new T.Color();
  const shallow=new T.Color("#337384"),deep=new T.Color("#0b3440");
  function disposeObject(root:T.Object3D) {
    const seen=new Set<T.Material>();
    root.traverse(object=>{
      if(!(object instanceof T.Mesh||object instanceof T.LineSegments||object instanceof T.Points||object instanceof T.Sprite))return;
      if(!(object instanceof T.Sprite)) object.geometry.dispose();
      const materials:T.Material[]=Array.isArray(object.material)?object.material:[object.material];
      materials.forEach(material=>{
        if(seen.has(material))return;
        seen.add(material);
        Object.values(material).forEach(value=>{if(value instanceof T.Texture)value.dispose();});
        material.dispose();
      });
    });
  }
  if(modelUrl) {
    new GLTFLoader().load(modelUrl,({scene:model})=>{
      if(disposed){disposeObject(model);return;}
      model.updateMatrixWorld(true);
      colliders.push(new T.Box3().setFromObject(model));
      map.add(model);
    },undefined,()=>{ /* The built-in scene remains playable if an optional model fails. */ });
  }
  return {
    clearance(x:number,z:number,depth:number) {
      point.set(x,-depth,z);
      let nearest=Infinity;
      for(const box of colliders){
        if(box.containsPoint(point)) return 0;
        nearest=Math.min(nearest,box.distanceToPoint(point));
      }
      return nearest;
    },
    render(p:Pose,pitch:number,lit:boolean,fish:Fish[],time:number) {
      camera.position.set(p.x,-p.depth,-p.z);
      target.set(p.x+Math.sin(p.yaw)*10,-p.depth-Math.tan(pitch)*10,-p.z-Math.cos(p.yaw)*10);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      lamp.position.copy(camera.position);
      lamp.target.position.copy(target);
      lamp.visible=lit;
      background.copy(shallow).lerp(deep,Math.min(1,p.depth/30));
      scene.background=background;
      (scene.fog as T.FogExp2).color.copy(background);
      fish.forEach((f,index)=>{
        dummy.position.set(f.x,-f.y,f.z);
        dummy.rotation.y=time*.00026+index*.4;
        dummy.updateMatrix();
        school.setMatrixAt(index,dummy.matrix);
      });
      school.instanceMatrix.needsUpdate=true;
      particles.position.y=Math.sin(time*.00042)*.24;
      renderer.render(scene,camera);
      let best:{cell:string;distance:number;score:number;clue:string}|null=null;
      if(lit) for(const cell of cells){
        if(!cell.clue)continue;
        sample.set(cell.x,cell.y+.1,-cell.z);
        const distance=sample.distanceTo(camera.position);
        if(distance>18)continue;
        point.copy(sample).project(camera);
        if(point.z < -1 || point.z > 1)continue;
        const score=Math.hypot(point.x*480,point.y*260);
        if(score>94||(best&&score>=best.score))continue;
        raycaster.ray.origin.copy(camera.position);
        raycaster.ray.direction.copy(sample).sub(camera.position).normalize();
        const hit=raycaster.intersectObjects(map.children,true).find(hit=>!(hit.object instanceof T.Points));
        if(hit&&hit.distance<distance-.32)continue;
        best={cell:cell.cell,distance,score,clue:cell.clue};
      }
      return best;
    },
    dispose(){
      disposed=true;
      disposeObject(scene);
      renderer.dispose();
    }
  };
}
