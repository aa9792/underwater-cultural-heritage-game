import { Vector3 } from "three";

export function createSchool(clearance: (x:number,z:number,depth:number)=>number, site={x:0,z:43},count=22) {
  const homes=[site,{x:-47,z:32},{x:47,z:-34},{x:-42,z:-48},{x:36,z:54}];
  const fish = Array.from({length:count},(_,i)=>{
    const pod=i<count*.54?0:i<count*.87?1:2, angle=i*2.39996;
    const home=homes[i%homes.length];
    return { pod, home, size:[.37,.69,1.25][pod], position:new Vector3(home.x+Math.sin(angle)*7,21+Math.sin(i)*2.1,home.z+Math.cos(angle)*7),
      velocity:new Vector3(.32,0,.06), yaw:0, phase:i*.79 };
  });
  const positions=fish.map(f=>f.position.clone());
  const velocities=fish.map(f=>f.velocity.clone());
  const center=new Vector3(), heading=new Vector3(), separate=new Vector3(), offset=new Vector3(), desired=new Vector3();
  return (dt:number,time:number,rov?:{x:number;z:number;depth:number})=>{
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
      desired.set(f.home.x+Math.cos(orbit)*15-p.x,21.2+Math.sin(orbit*2)-p.y,f.home.z+Math.sin(orbit)*13-p.z).multiplyScalar(.045);
      if(count){desired.addScaledVector(center.divideScalar(count).sub(p),.10);desired.addScaledVector(heading.divideScalar(count),.6);}
      desired.addScaledVector(separate,.48);
      const lookX=p.x+f.velocity.x*4,lookZ=p.z+f.velocity.z*4;
      if(clearance(lookX,lookZ,p.y)<1.6){
        desired.y-=.55;
        desired.x+=Math.sign(p.x-site.x||1)*.48;
      }
      desired.y=Math.max(-.16,Math.min(.16,desired.y));
      const pulse=.5+.5*Math.sin(time*.00044+f.phase);
      let escape=0;
      if(rov){
        offset.set(p.x-rov.x,(p.y-rov.depth)*.66,p.z-rov.z);
        const gap=offset.length();
        if(gap>.01&&gap<8){escape=(8-gap)/8;desired.addScaledVector(offset,escape*1.6/gap);}
      }
      desired.clampLength([.50,.80,.30][f.pod]*1.25,([.73,.97,.52][f.pod]+pulse*[.17,.23,.18][f.pod])*1.25+escape*.22);
      f.velocity.lerp(desired,1-Math.exp(-dt*.9));
      f.position.addScaledVector(f.velocity,dt);
      const angle=Math.atan2(-f.velocity.z,f.velocity.x);
      f.yaw+=Math.atan2(Math.sin(angle-f.yaw),Math.cos(angle-f.yaw))*(1-Math.exp(-dt*1.8));
    });
    return fish;
  };
}
