import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { generateScene } from "../../lib/rov3d/sceneGenerator";
import { scanSonar, type SonarRange } from "../../lib/rov3d/sonar";
import { regions, type Region } from "../../lib/rov3d/regions";

export type Pose = { x:number; z:number; depth:number; yaw:number };
export type Fish = { position:T.Vector3; size:number; yaw:number; phase:number };

export function createRovWorld(canvas: HTMLCanvasElement, zone:number, evidence:readonly number[], clues:readonly string[], modelUrl?:string, clueCount=4,region:Region=regions[0],shipName?:string,letteringIndex=0) {
  const renderer=new T.WebGLRenderer({canvas, antialias:true, preserveDrawingBuffer:true, powerPreference:"high-performance"});
  renderer.setPixelRatio(1);
  renderer.setSize(960,520,false);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  const {scene,cells,colliders,trail,layout,ground,nameSurface,nameSide}=generateScene(zone,evidence,clues,clueCount,region);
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
  const nameCenter=shipName?nameSurface(.5,.5,letteringIndex):null;
  if(nameCenter)nameCenter.z*=-1;
  if(shipName){
    const plate=document.createElement("canvas");
    plate.width=768;plate.height=192;
    const ink=plate.getContext("2d");
    if(ink){
      ink.fillStyle=["#a39779","#8e9583","#b3a17f"][letteringIndex%3];ink.textAlign="center";ink.textBaseline="middle";
      ink.font='bold 110px "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif';
      ink.fillText(shipName,384,99,720);
      // Scraped paint, pitting and plank seams reveal the original hull under the letters.
      ink.globalCompositeOperation="destination-out";
      let wear=zone+532;
      const random=()=>((wear=(Math.imul(wear,1664525)+1013904223)>>>0)/4294967296);
      for(let i=0;i<83;i++){
        ink.globalAlpha=.18+random()*.57;
        ink.beginPath();
        ink.ellipse(random()*768,random()*192,3+random()*22,1+random()*8,random()*.9,0,Math.PI*2);
        ink.fill();
      }
      for(let i=0;i<1050;i++){
        const x=random()*768,y=random()*192;
        ink.globalAlpha=.2+random()*.55;
        ink.fillRect(x,y,1+random()*13,1+random()*3);
      }
      [63,128].forEach(y=>{ink.globalAlpha=region.wood?.8:.35;ink.fillRect(0,y,768,2.5);});
      ink.globalCompositeOperation="source-atop";
      for(let i=0;i<74;i++){
        ink.globalAlpha=.24+random()*.32;
        ink.fillStyle=i%2===0?"#514130":"#465748";
        ink.fillRect(random()*768,random()*192,2+random()*18,2+random()*24);
      }
      const texture=new T.CanvasTexture(plate);
      texture.colorSpace=T.SRGBColorSpace;
      const material=new T.MeshStandardMaterial({map:texture,roughness:.94,transparent:true,alphaTest:.04,opacity:.76,depthWrite:false,side:T.DoubleSide});
      const geometry=new T.PlaneGeometry(1,1,12,5);
      const positions=geometry.getAttribute("position"),uv=geometry.getAttribute("uv");
      for(let i=0;i<positions.count;i++){
        const p=nameSurface(uv.getX(i),uv.getY(i),letteringIndex);
        positions.setXYZ(i,p.x,p.y,-p.z);
      }
      geometry.computeVertexNormals();
      scene.add(new T.Mesh(geometry,material));
    }
  }
  marker("N ↑",layout.dx,-28.98,33.15+layout.dz,.62);
  const camera=new T.PerspectiveCamera(56,960/520,.12,165);
  const target=new T.Vector3();
  const lamp=new T.SpotLight("#fff5dd",920,38,.48,.55,1.55);
  const fill=new T.PointLight("#b2efff",58,15,1.5);
  scene.add(lamp,lamp.target,fill);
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
    dust[i]=Math.sin(i*73.71)*104;
    dust[i+1]=-30*(.5+.5*Math.sin(i*12.39));
    dust[i+2]=Math.cos(i*41.33)*104;
  }
  const particles=new T.Points(new T.BufferGeometry().setAttribute("position",new T.BufferAttribute(dust,3)),
    new T.PointsMaterial({color:"#b7d6cb",size:.034,transparent:true,opacity:.47,depthWrite:false}));
  map.add(particles);
  const dummy=new T.Object3D();
  const sample=new T.Vector3();
  const point=new T.Vector3();
  const tailOffset=new T.Vector3();
  const raycaster=new T.Raycaster();
  const travelRay=new T.Raycaster();
  map.updateMatrixWorld(true);
  const solidMeshes=map.children.filter(object=>object instanceof T.Mesh && object!==ground && !(object instanceof T.InstancedMesh) && !(object.material instanceof T.ShaderMaterial));
  const rocks=map.children.find(object=>object instanceof T.InstancedMesh) as T.InstancedMesh|undefined;
  const rockMatrix=new T.Matrix4();
  const rockPosition=new T.Vector3(),rockScale=new T.Vector3(),rockRotation=new T.Quaternion();
  const rockTests=Array.from({length:145},(_,index)=>{
    rocks?.getMatrixAt(index,rockMatrix);rockMatrix.decompose(rockPosition,rockRotation,rockScale);
    return {position:rockPosition.clone().add(rocks?.position??new T.Vector3()),scale:rockScale.clone()};
  });
  let disposed=false;
  const background=new T.Color();
  const shallow=new T.Color("#337384"),deep=new T.Color(region.water);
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
  const sonarRay=new T.Raycaster();
  const acousticPosition=new T.Vector3(), acousticHit=new T.Vector3();
  const acousticSphere=new T.Sphere();
  const world = {
    layout,trail,
    floor(x:number,z:number) {
      const divisions=176,size=248;
      const fx=T.MathUtils.clamp((x+size/2)/size*divisions,0,divisions-.0001);
      const fz=T.MathUtils.clamp((z+size/2)/size*divisions,0,divisions-.0001);
      const col=Math.floor(fx),row=Math.floor(fz),u=fx-col,v=fz-row;
      const vertices=ground.geometry.attributes.position;
      const a=row*(divisions+1)+col,b=a+divisions+1;
      const h=-vertices.getY(a),r=-vertices.getY(a+1),d=-vertices.getY(b),dr=-vertices.getY(b+1);
      return u+v<=1?h+(r-h)*u+(d-h)*v:dr+(d-dr)*(1-u)+(r-dr)*(1-v);
    },
    ping(p:Pose,range:SonarRange) {
      return scanSonar(range,angle=>{
        const azimuth=p.yaw+angle;
        const x=Math.sin(azimuth),z=Math.cos(azimuth);
        const returns:number[]=[];
        for(const slope of [-.05,.07,.23]){
          sonarRay.ray.origin.set(p.x,-p.depth,-p.z);
          sonarRay.ray.direction.set(x,-slope,-z).normalize();
          sonarRay.far=range;
          let distance=sonarRay.intersectObjects(solidMeshes,false)[0]?.distance??Infinity;
          for(const rock of rockTests){
            acousticPosition.set(rock.position.x,rock.position.y,-rock.position.z);
            acousticSphere.set(acousticPosition,Math.max(rock.scale.x,rock.scale.y,rock.scale.z)*.85);
            if(sonarRay.ray.intersectSphere(acousticSphere,acousticHit))
              distance=Math.min(distance,sonarRay.ray.origin.distanceTo(acousticHit));
          }
          for(let m=1;m<Math.min(range,distance);m+=1.5){
            if(p.depth+slope*m>=world.floor(p.x+x*m,p.z+z*m)){distance=m;break;}
          }
          if(distance<=range)returns.push(distance);
        }
        return returns;
      });
    },
    blocks(from:Pose,x:number,z:number,depth:number) {
      const dx=x-from.x,dz=z-from.z,dy=from.depth-depth;
      const length=Math.hypot(dx,dz,dy);
      if(length<.0001)return false;
      for(const rock of rockTests){
        const r=rock.position,s=rock.scale;
        const gap=(a:number,b:number,c:number)=>Math.hypot((a-r.x)/(s.x+.24),(b-r.y)/(s.y+.24),(c-r.z)/(s.z+.24));
        if(gap(x,-depth,z)<1&&gap(x,-depth,z)<gap(from.x,-from.depth,from.z))return true;
      }
      travelRay.ray.origin.set(from.x,-from.depth,-from.z);
      travelRay.ray.direction.set(dx,dy,-dz).normalize();
      travelRay.far=length+.28;
      return travelRay.intersectObjects(solidMeshes,false).length>0;
    },
    observe(index:number) {
      const clue=trail[index];
      sample.set(clue?.x??layout.x,clue?.y??-27.5,-(clue?.z??layout.z));
      const distance=sample.distanceTo(camera.position);
      if(distance>(clue?12:21))return false;
      point.copy(sample).project(camera);
      if(Math.abs(point.x)>.65||Math.abs(point.y)>.72||point.z< -1||point.z>1)return false;
      travelRay.ray.origin.copy(camera.position);
      travelRay.ray.direction.copy(sample).sub(camera.position).normalize();
      travelRay.far=Math.max(0,distance-(clue?.85:5));
      return travelRay.intersectObjects([ground,...solidMeshes],false).length===0;
    },
    clearance(x:number,z:number,depth:number) {
      point.set(x,-depth,z);
      let nearest=Infinity;
      for(const box of colliders){
        if(box.containsPoint(point)) return 0;
        nearest=Math.min(nearest,box.distanceToPoint(point));
      }
      return nearest;
    },
    render(p:Pose,pitch:number,lit:boolean,fish:Fish[],time:number,sediment=0) {
      camera.position.set(p.x,-p.depth,-p.z);
      target.set(p.x+Math.sin(p.yaw)*10,-p.depth-Math.tan(pitch)*10,-p.z-Math.cos(p.yaw)*10);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      lamp.position.copy(camera.position);
      lamp.target.position.copy(target);
      lamp.visible=lit;
      fill.position.copy(camera.position);
      fill.visible=lit;
      background.copy(shallow).lerp(deep,Math.min(1,p.depth/30));
      scene.background=background;
      (scene.fog as T.FogExp2).color.copy(background);
      (scene.fog as T.FogExp2).density=region.fog+sediment*.025;
      school.count=tails.count=fins.count=Math.min(region.fish,fish.length);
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
      if(lit && nameCenter && (camera.position.x-nameCenter.x)*nameSide(letteringIndex)>1.4){
        const distance=nameCenter.distanceTo(camera.position);
        point.copy(nameCenter).project(camera);
        const score=Math.hypot(point.x*480,point.y*260);
        if(distance>=2 && distance<=8 && point.z>=-1 && point.z<=1 && score<=96){
          raycaster.ray.origin.copy(camera.position);
          raycaster.ray.direction.copy(nameCenter).sub(camera.position).normalize();
          const hit=raycaster.intersectObjects(map.children,true).find(hit=>!(hit.object instanceof T.Points));
          if(!hit||hit.distance>=distance-.12)best={cell:"船名",distance,score,clue:"船身舊字"};
        }
      }
      if(lit) for(const cell of cells){
        if(!cell.clue)continue;
        sample.set(cell.x,cell.y+.1,-cell.z);
        const distance=sample.distanceTo(camera.position);
        if(distance>18)continue;
        point.copy(sample).project(camera);
        if(point.z < -1 || point.z > 1)continue;
        const score=Math.hypot(point.x*480,point.y*260);
        if(score>124||(best&&score>=best.score))continue;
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
  return world;
}
