// Drive71 lane07 canal reverse: double grade feedforward +
// S-brake creep trap.
// (1) Drive69 truck/lorry vTgt shift (grade*g/gain, throttle-
// unscaled) union Drive70 demand feedforward double-counted
// gravity: reverse-up equilibrium overshot target (truck
// thr-.5 -10% settled -5.75 vs -4.6 km/h target, -18% claw
// -6.88; lorry -5.96 vs -3.68; full S pinned at rev cap
// uphill). Fix: sole unscaled demand feedforward —
// equilibrium AT vTgt at any throttle, demand still saturates
// at -revA*claw on steep banks. (Thr-scaled single FF was
// measured too: gentle S under-compensated, truck/lorry
// rolled forward +5.3/+9.7 km/h on -10/-18%.)
// (2) S pressed at standstill on the bank: gravity creep
// +0.3 km/h crossed the .05 m/s S-brake gate, flipping R
// intent into patch-capped service brake that cannot hold
// a -25% silt bank — truck crept deeper ~12 s before claw
// grip let reverse engage (esc 17.5-24.8 s), lorry crept
// until intake stall then rolled to centre (back 3.3 m).
// Fix: revArmed heavy vehicles keep R engaged at crawl
// (<.35 m/s); S-stop from speed never arms revArmed, light
// class keeps brake-hold at the edge (no centre slide).
// + front hill-hold supplement at full S while creeping
// forward (rear claws, front holds: roll-deeper back
// 1.8-2.5 m -> 0.01-0.65 m tractor/truck).
// After: truck edge rev-out 17.2-22.1 s back<=0.65, lorry
// dry edge 17.7->8.3 s, tractor back<=0.07; gentle -.3/-.5 still
// bogs deep; scooter centre/edge still stalled.
// Run: node --experimental-strip-types src/sim/drive71CanalReverse.test.ts
declare const process: any;
let fail=0; const chk=(n:string,ok:boolean,d='')=>{console.log(ok?'PASS':'FAIL',n,d);if(!ok)fail++;};
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { WaterModel } from './water.ts';
import { StallMachine } from './stall.ts';
import { RutStore, RUT_GRIP_CAP } from './ruts.ts';
import { heightAt, waterDepthAt, mudDepthAt, surfaceAt, LOOP, FIELD_RECTS } from '../world/height.ts';
const DT=1/60, zc=(x:number)=>3*Math.sin(Math.PI*x/LOOP.a);
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
// FAITHFUL main.ts: grade +-2.2/4.4, lagged wheelSurf, ruts, bleed clamp
function run(id:VehicleId,x0:number,z0:number,heading:number,pol:(t:number)=>[number,number],opts:{secs?:number,dwell?:number,v0?:number,brakeDwell?:boolean,target?:(v:any)=>boolean}={}){
 const secs=opts.secs??35,dwell=opts.dwell??3;
 const v=new Vehicle(id);v.x=x0;v.z=z0;v.heading=heading;v.speed=opts.v0??0;
 const wm=new WaterModel(id),sm=new StallMachine(id),ruts=new RutStore();
 let waterGrip=[1,1,1,1],waterLoad=[1,1,1,1];
 const wheelSurf:[number,number,number,number][]=[[1,0,.12,0],[1,0,.12,0],[1,0,.12,0],[1,0,.12,0]];
 let escT=-1,state='',maxD=0,minZ=v.z,maxZ=v.z,back=0;
 for(let i=0;i<(dwell+secs)*60;i++){const t=i*DT;const[th,st]=t<dwell?[0,0]:pol(t-dwell);
  const fx=Math.sin(v.heading),fz=Math.cos(v.heading),lx=Math.cos(v.heading),lz=-Math.sin(v.heading);
  v.grade=(heightAt(v.x+fx*2.2,v.z+fz*2.2)-heightAt(v.x-fx*2.2,v.z-fz*2.2))/4.4;
  const sp=SPECS[id],ht=Math.max(0,sp.track)/2;
  const offs:[number,number][]=[[sp.axleF,ht],[sp.axleF,-ht],[sp.axleR,ht],[sp.axleR,-ht]];
  const samples=offs.map(([a,b])=>{const x=v.x+fx*a+lx*b,z=v.z+fz*a+lz*b;return{water:waterDepthAt(x,z),mud:mudDepthAt(x,z)}});
  for(let j=0;j<4;j++){const[a,b]=offs[j],px=v.x+fx*a+lx*b,pz=v.z+fz*a+lz*b,sf=surfaceAt(px,pz);
   const gripT=((sf.kind==='ford'||sf.kind==='mud'||sf.kind==='water'||sf.kind==='johad')?Math.min(RUT_GRIP_CAP,sf.grip+ruts.bonusAt(px,pz,t)):sf.grip)*waterGrip[j];
   wheelSurf[j][0]+=(gripT-wheelSurf[j][0])*(1-Math.exp(-DT*(gripT<wheelSurf[j][0]?16:5)));
   wheelSurf[j][1]+=(sf.roll-wheelSurf[j][1])*(1-Math.exp(-DT*(sf.roll>wheelSurf[j][1]?16:5)));
   wheelSurf[j][2]+=(sf.bump-wheelSurf[j][2])*(1-Math.exp(-DT*5));}
  v.setWheelSurfaces(wheelSurf.map(w=>[w[0],w[1],w[2]]as[number,number,number]));v.setWheelLoads(waterLoad);
  const out=wm.step(DT,{vx:v.speed,vy:v.vy,drive:th,steer:st,wheelLongSlip:v.wheelLongSlip,samples});
  waterGrip=out.gripScale;waterLoad=out.loadScale;v.extDriveScale=out.driveScale;v.extYawAccel=out.yawAccel;
  const stm=sm.update(DT,{depthAtIntake:out.intakeDepth,waterDepth:waterDepthAt(v.x,v.z),sinkage:out.sinkage,bellyGrounded:out.bellyK>.5,mudDepth:mudDepthAt(v.x,v.z),speed:v.speed,throttle:th,steer:st});
  wm.sinkage=Math.max(0,wm.sinkage-stm.reliefRate*DT);state=stm.state;
  const bleed=(out.dragAccel+out.suctionAccel)*DT;
  if(Math.sign(v.speed+bleed)===Math.sign(v.speed))v.speed+=bleed;else v.speed=0;
  v.step(DT,{throttle:th*stm.driveScale,steer:st,brake:t<dwell&&!!opts.brakeDwell,handbrake:false});
  if(Math.abs(v.speed)>.3)for(let j=0;j<4;j++)if(samples[j].mud>.03){const[a,b]=offs[j];ruts.stamp(v.x+fx*a+lx*b,v.z+fz*a+lz*b,fx,fz,.11,t,clamp(.3+out.sinkTyre[j]*2+samples[j].mud,.25,.9));}
  maxD=Math.max(maxD,waterDepthAt(v.x,v.z));minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z);
  if(t>=dwell)back=Math.max(back,-( (v.x-x0)*Math.sin(heading)+(v.z-z0)*Math.cos(heading) )*Math.sign(pol(0)[0]||1));
  const done=opts.target?opts.target(v):(waterDepthAt(v.x,v.z)<=.02&&Math.hypot(v.x-x0,v.z-z0)>3);
  if(escT<0&&t>=dwell&&done){escT=t-dwell;break;}}
 return{esc:+escT.toFixed(1),dist:+Math.hypot(v.x-x0,v.z-z0).toFixed(2),depth:+waterDepthAt(v.x,v.z).toFixed(2),state,maxD:+maxD.toFixed(2),x:+v.x.toFixed(1),z:+v.z.toFixed(1),surf:surfaceAt(v.x,v.z).kind,kmh:+(v.speed*3.6).toFixed(1),back:+back.toFixed(2)};}


const BX=30,BZ=zc(BX);
// synthetic constant-grade reverse equilibrium == flat target
function gradeRun(id:VehicleId,grade:number,thr:number,ext:number){
 const v=new Vehicle(id);
 for(let i=0;i<12*60;i++){v.grade=grade;v.extDriveScale=ext;
  v.step(DT,{throttle:thr,steer:0,brake:false,handbrake:false});}
 return v.speed*3.6;}
for(const [id,flat] of [['truck',[-2.35,-4.34,-9.72]],['lorry',[-1.85,-3.43,-7.73]]] as [VehicleId,number[]][]){
 [-.3,-.5,-1].forEach((thr,i)=>{
  const g10=gradeRun(id,-.10,thr,1),g18=gradeRun(id,-.18,thr,2.38);
  chk(`${id} rev-up equilibrium at target thr${thr} (no double FF)`,
   Math.abs(g10-flat[i])<.15&&Math.abs(g18-flat[i])<.15,
   `-10%=${g10.toFixed(2)} -18%claw=${g18.toFixed(2)} flat=${flat[i]}`);});
 const creep=gradeRun(id,-.18,-.3,1);
 chk(`${id} gentle S -18% dry holds/climbs, no fwd runaway (was +9.6)`,
  creep<0&&creep>-3,`settle=${creep.toFixed(2)}`);}
for(const id of ['tractor','truck','lorry'] as VehicleId[]){
 const e26=run(id,BX,BZ+2.6,Math.PI,()=>[-1,0],{secs:28,brakeDwell:true});
 const e34=run(id,BX,BZ+3.4,Math.PI,()=>[-1,0],{secs:28,brakeDwell:true});
 chk(`${id} nose-in revOut off2.6+3.4 escape, no stall-roll`,
  e26.esc>0&&e26.esc<21&&e34.esc>0&&e34.esc<20&&(id==='lorry'||(e26.back<.8&&e34.back<.8)),
  `2.6=${e26.esc}s back=${e26.back} 3.4=${e34.esc}s back=${e34.back}`);
 const g=run(id,BX,BZ+2.6,Math.PI,()=>[-.5,0],{secs:25,brakeDwell:true});
 chk(`${id} gentle rev -.5 at edge still bogs deep`,g.esc<0&&g.depth>.35,
  `depth=${g.depth} back=${g.back}`);
 const f0=FIELD_RECTS[0];
 const farmOut=run(id,f0.x,f0.z,0,()=>[-1,0],{secs:25,target:v=>v.z<=f0.z-16});
 chk(`${id} farm reverse exit`,farmOut.esc>0&&farmOut.esc<14,`esc=${farmOut.esc}`);}
{ const sc=run('scooter',BX,BZ+3.0,Math.PI,()=>[-1,0],{secs:15,brakeDwell:true});
  chk('scooter nose-in edge brake-held, no centre slide (back<1.2)',
   sc.esc<0&&sc.back<1.2&&sc.state==='stalled',`back=${sc.back} depth=${sc.depth} state=${sc.state}`); }
console.log(fail?`drive71CanalReverse: ${fail} FAIL`:'drive71CanalReverse: ALL PASS');
if(fail)process.exit(1);
