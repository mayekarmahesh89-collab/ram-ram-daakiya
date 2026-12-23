// Drive70 lane07 canal bank straddle + farm traversal.
// Ratin: powerful vehicle escapes harshly, only truly trapped
// stays stuck, both directions, farm entry.
// Before (efeb533, faithful main.ts wiring: grade +-2.2/4.4,
// lagged per-tyre surfaces, ruts): canal CENTRE reverse-out
// worked (Drive68) but the bank EDGE was a worse trap than
// the centre — tractor nose-in full-S reverse-out at offset
// 2.2/2.6/3.0 m never escaped in 25 s (net ~0.1 m, rolled
// 0.8 m deeper, equilibrated -0.2 km/h at grade -24..-28%),
// truck at dry offset 3.4 m never escaped; centre tractor
// reversed out in 33.8 s. Root causes: (1) reverse PD demand
// capped force at gain*revCap (tractor 2.67 m/s2) however
// large revA*claw grew — no gravity feedforward reversing
// uphill; (2) claw/seal rut bite was priced per-tyre by
// siltK[i], so the driven rear on firm bank (mud 0) got
// gripScale exactly 1 while the front sat in silt.
// After: reverse grade feedforward (throttle-graded, uphill
// only) + bite floored at vehicle silt fraction. Gentle
// reverse still rolls back and bogs; scooter centre/flooded
// farm still genuinely stuck; ford/farm/cross unchanged.
// Run: node --experimental-strip-types src/sim/drive70CanalBank.test.ts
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
for(const id of['tractor','truck']as VehicleId[]){
 const cF=run(id,BX,BZ,0,()=>[1,0]),cR=run(id,BX,BZ,0,()=>[-1,0]);
 chk(`${id} centre fwd+rev escape, rev slower`,cF.esc>0&&cR.esc>cF.esc&&cR.esc<20,`fwd=${cF.esc} rev=${cR.esc}`);
 for(const off of[2.2,2.6,3.0]){
  const n=run(id,BX,BZ+off,Math.PI,()=>[-1,0],{secs:28,brakeDwell:true});
  const s=run(id,BX,BZ-off,0,()=>[-1,0],{secs:28,brakeDwell:true});
  chk(`${id} nose-in revOut off${off} both banks escape (was never/slower)`,
   n.esc>0&&n.esc<24&&s.esc>0&&s.esc<24&&n.back<1.3,`N=${n.esc}s back=${n.back} S=${s.esc}s`);
 }
 const g=run(id,BX,BZ+2.6,Math.PI,()=>[-.5,0],{secs:25,brakeDwell:true});
 chk(`${id} gentle rev -.5 at edge still bogs deep`,g.esc<0&&g.depth>.35,`depth=${g.depth} back=${g.back}`);
 const crossN=run(id,BX,BZ-7,0,()=>[1,0],{secs:30,dwell:0,target:v=>v.z-BZ>=6});
 const crossS=run(id,BX,BZ+7,Math.PI,()=>[1,0],{secs:30,dwell:0,target:v=>BZ-v.z>=6});
 chk(`${id} canal cross both directions from rest`,crossN.esc>0&&crossS.esc>0&&crossN.maxD>.6,`S>N=${crossN.esc} N>S=${crossS.esc}`);
 const f0=FIELD_RECTS[0],f2=FIELD_RECTS[2];
 const farmIn=run(id,f0.x,f0.z-19,0,()=>[1,0],{secs:25,dwell:0,target:v=>v.z>=f0.z});
 const farmOut=run(id,f0.x,f0.z,0,()=>[-1,0],{secs:25,target:v=>v.z<=f0.z-16});
 const floodOut=run(id,f2.x,f2.z,Math.PI,()=>[1,0],{secs:25,target:v=>v.z<=f2.z-14});
 chk(`${id} farm entry sarson + reverse exit + flooded exit`,farmIn.esc>0&&farmOut.esc>0&&floodOut.esc>0,
  `in=${farmIn.esc} revOut=${farmOut.esc} floodOut=${floodOut.esc}`);
}
{ const t=run('truck',BX,BZ+3.4,Math.PI,()=>[-1,0],{secs:30,brakeDwell:true});
  chk('truck nose-in revOut dry off3.4 escapes (was never in 25s)',t.esc>0&&t.esc<29,`esc=${t.esc} back=${t.back}`); }
{ const sc=run('scooter',BX,BZ,0,()=>[1,0],{secs:15});
  const ford=run('scooter',-40,zc(-40)-7,0,()=>[1,0],{secs:20,dwell:0,target:v=>v.z-zc(-40)>=6});
  const f0=FIELD_RECTS[0],f2=FIELD_RECTS[2];
  const farmIn=run('scooter',f0.x,f0.z-19,0,()=>[1,0],{secs:25,dwell:0,target:v=>v.z>=f0.z});
  const flood=run('scooter',f2.x,f2.z,0,()=>[1,0],{secs:15});
  chk('scooter canal centre still stalled (push/tow class)',sc.esc<0&&sc.state==='stalled',`state=${sc.state}`);
  chk('scooter ford cross + sarson farm entry',ford.esc>0&&farmIn.esc>0,`ford=${ford.esc} farm=${farmIn.esc}`);
  chk('scooter flooded farm centre still bogged',flood.esc<0&&flood.state==='bogged',`state=${flood.state} dist=${flood.dist}`); }
console.log(fail?`drive70CanalBank: ${fail} FAIL`:'drive70CanalBank: ALL PASS');
if(fail)process.exit(1);
