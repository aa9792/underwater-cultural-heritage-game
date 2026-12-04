import { Vector3 } from "three";

export function createSchool(clearance: (x:number,z:number,depth:number)=>number) {
  const fish = Array.from({length:22},(_,i)=>{
    const pod=i<14?0:1, angle=i*2.39996;
    return { pod, size:pod?.69:.37, position:new Vector3(Math.sin(angle)*6+(pod?10:-8),24+Math.sin(i)*1.6,44+Math.cos(angle)*6),
      velocity:new Vector3(.32,0,.06), yaw:0, phase:i*.79 };
  });
  const positions=fish.map(f=>f.position.clone());
  const velocities=fish.map(f=>f.velocity.clone());
  const center=new Vector3(), heading=new Vector3(), separate=new Vector3(), offset=new Vector3(), desired=new Vector3();
  return (dt:number,time:number)=>{
    fish.forEach((f,i)=>{positions[i].copy(f.position);velocities[i].copy(f.velocity);});
    fish.forEach((f,i)=>{
      center.set(0,0,0);heading.set(0,0,0);separate.set(0,0,0);
      const p=positions[i];let count=0;
      fish.forEach((other,j)=>{
        if(i===j)return;
        offset.subVectors(positions[j],p);
        const radius=offset.length();
        if(radius<1.7&&radius>.001) separate.addScaledVector(offset,-(1.7-radius)/radius);
        if(other.pod===f.pod&&radius<12){center.add(positions[j]);heading.add(velocities[j]);count++;}
      });
      const orbit=time*.000024+f.pod*2.5;
      desired.set(Math.cos(orbit)*12-p.x,23.2+Math.sin(orbit*2)-p.y,43+Math.sin(orbit)*11-p.z).multiplyScalar(.045);
      if(count){desired.addScaledVector(center.divideScalar(count).sub(p),.10);desired.addScaledVector(heading.divideScalar(count),.6);}
      desired.addScaledVector(separate,.48);
      const lookX=p.x+f.velocity.x*4,lookZ=p.z+f.velocity.z*4;
      if(clearance(lookX,lookZ,p.y)<1.6){
        desired.y-=.55;
        desired.x+=Math.sign(p.x||1)*.48;
      }
      desired.y=Math.max(-.16,Math.min(.16,desired.y));
      const pulse=.5+.5*Math.sin(time*.00044+f.phase);
      desired.clampLength(f.pod?.32:.22,f.pod?.54+pulse*.13:.38+pulse*.10);
      f.velocity.lerp(desired,1-Math.exp(-dt*.9));
      f.position.addScaledVector(f.velocity,dt);
      const angle=Math.atan2(-f.velocity.z,f.velocity.x);
      f.yaw+=Math.atan2(Math.sin(angle-f.yaw),Math.cos(angle-f.yaw))*(1-Math.exp(-dt*1.8));
    });
    return fish;
  };
}
