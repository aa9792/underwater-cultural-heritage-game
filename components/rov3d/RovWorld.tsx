import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { generateScene } from "../../lib/rov3d/sceneGenerator";

export type Pose = { x:number; z:number; depth:number; yaw:number };
export type Fish = { position:T.Vector3; size:number; yaw:number; phase:number };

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
  const lamp=new T.SpotLight("#d8eee7",220,29,.44,.62,1.65);
  scene.add(lamp,lamp.target);
  const fishBody=new T.LatheGeometry([new T.Vector2(0,-.55),new T.Vector2(.06,-.41),
    new T.Vector2(.18,-.14),new T.Vector2(.20,.13),new T.Vector2(.13,.36),new T.Vector2(0,.51)],10)
    .rotateZ(-Math.PI/2).scale(1,1.14,.63);
  const fishMaterial=new T.MeshStandardMaterial({color:"#8b9c92",metalness:.35,roughness:.67,side:T.DoubleSide});
  const fin=(vertices:number[])=>{
    const geometry=new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();return geometry;
  };
  const school=new T.InstancedMesh(fishBody,fishMaterial,22);
  const tails=new T.InstancedMesh(fin([0,0,0,-.36,.22,0,-.22,0,0, 0,0,0,-.22,0,0,-.37,-.20,0]),fishMaterial,22);
  const fins=new T.InstancedMesh(fin([.19,-.07,0,-.18,-.15,.29,-.02,-.03,0, .19,-.07,0,-.02,-.03,0,-.18,-.15,-.29,
    .15,.16,0,-.12,.35,0,-.27,.11,0]),fishMaterial,22);
  school.frustumCulled=false;
  tails.frustumCulled=fins.frustumCulled=false;
  map.add(school,tails,fins);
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
  const tailOffset=new T.Vector3();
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
        dummy.position.set(f.position.x,-f.position.y,f.position.z);
        dummy.rotation.y=f.yaw;
        dummy.scale.setScalar(f.size);
        dummy.updateMatrix();
        school.setMatrixAt(index,dummy.matrix);
        fins.setMatrixAt(index,dummy.matrix);
        tailOffset.set(-.50*f.size,0,0).applyAxisAngle(T.Object3D.DEFAULT_UP,f.yaw);
        dummy.position.add(tailOffset);
        dummy.rotation.y+=Math.sin(time*.0052+f.phase)*.36;
        dummy.updateMatrix();
        tails.setMatrixAt(index,dummy.matrix);
      });
      school.instanceMatrix.needsUpdate=true;
      tails.instanceMatrix.needsUpdate=fins.instanceMatrix.needsUpdate=true;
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
