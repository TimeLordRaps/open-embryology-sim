const assert=require("node:assert/strict");
const {allocateOpening}=require("../src/budget");
const sites=["Harbor","Valley","Ridge"];
let evaluated=0,impossible=0;
// Slow reference with per-hour occupancy and enumeration including unused packs.
function score(trials,plan,lanes){
 const rows=trials.map(t=>{
   let missed=0,unfilled=0;
   for(const p of plan){
     let local=p.opening,shipment=p.ship;
     const occupied=new Map();
     let last=0;
     for(const time of t.starts[p.site]){
       let start=Math.max(time,last);
       if(local)local--;
       else if(shipment){shipment--;start=Math.max(start,p.arrival);}
       else {missed++;unfilled++;continue;}
       while(occupied.get(start)===lanes[p.site])start++;
       occupied.set(start,(occupied.get(start)||0)+1);
       last=start;
       if(start>time)missed++;
     }
   }
   return {missed,unfilled};
 });
 return [Math.max(...rows.map(r=>r.missed)),Math.max(...rows.map(r=>r.unfilled)),
   rows.reduce((s,r)=>s+r.missed,0),rows[0].missed,...rows.map(r=>r.unfilled)];
}
let seed=971;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296);}
for(let k=0;k<120;k++){
 const lanes=Object.fromEntries(sites.map(site=>[site,1+rand(3)]));
 const plan=sites.map(site=>({site,arrival:rand(8),ship:rand(6),opening:rand(5)}));
 const trials=Array.from({length:4},(_,i)=>({label:i?"Alternative":"Scheduled",starts:Object.fromEntries(sites.map(site=>{
   const t=Array.from({length:rand(8)},()=>rand(8)).sort((a,b)=>a-b);
   for(let j=lanes[site];j<t.length;j++)t[j]=Math.max(t[j],t[j-lanes[site]]+1);
   return [site,t];
 }))}));
 const before=JSON.stringify([trials,plan]);
 const limit=rand(12),base=score(trials,plan,lanes);
 const candidates=[],safe=[];
 const local=(p)=>trials.flatMap(t=>score([t],[p],lanes).slice(0,2));
 const floors=plan.map(p=>{
   const before=local(p);
   for(let opening=0;opening<=p.opening;opening++){
     if(local({...p,opening}).every((n,i)=>n<=before[i]))return opening;
   }
   throw Error("Current stock must pass");
 });
 for(let a=0;a<=limit;a++)for(let b=0;b<=limit-a;b++)for(let c=0;c<=limit-a-b;c++){
   candidates.push(score(trials,plan.map((p,i)=>({...p,opening:[a,b,c][i]})),lanes));
   if(a>=floors[0]&&b>=floors[1]&&c>=floors[2])safe.push(candidates.at(-1));
   evaluated++;
 }
 candidates.sort((x,y)=>x[0]-y[0]||x[1]-y[1]||x[2]-y[2]||x[3]-y[3]);
 const guarded=allocateOpening(trials,lanes,plan,limit,true,true,true);
 assert.deepEqual(guarded.siteChecks.map(s=>s.minimum),floors);
 assert.equal(guarded.siteMinimum,floors.reduce((a,b)=>a+b,0));
 const independent=candidates.find(s=>safe.includes(s));
 assert.equal(guarded.plan===null,!independent);
 if(guarded.plan){
   assert.deepEqual(score(trials,guarded.plan,lanes).slice(0,4),independent.slice(0,4));
   for(const [i,s] of guarded.siteChecks.entries()){
     assert.deepEqual(s.after.flatMap(r=>[r.missed,r.unfilled]),local(guarded.plan[i]));
     assert(s.after.every((r,k)=>r.missed<=s.before[k].missed&&r.unfilled<=s.before[k].unfilled));
   }
 }
 for(const protect of [true,false])for(const guard of [true,false]){
   const result=allocateOpening(trials,lanes,plan,limit,protect,guard);
   const target=candidates.find(s=>(!protect||s[3]<=base[3])&&(!guard||s.slice(4).every((n,i)=>n<=base[i+4])));
   if(!target){assert.equal(result.plan,null);impossible++;continue;}
   assert.deepEqual(score(trials,result.plan,lanes).slice(0,4),target.slice(0,4));
   assert.deepEqual(result.plan.map(p=>p.ship),plan.map(p=>p.ship));
   assert.equal(result.plan.reduce((n,p)=>n+p.opening,0)+result.unallocated,limit);
   assert.deepEqual(result,allocateOpening(trials,lanes,plan,limit,protect,guard));
 }
 assert.equal(JSON.stringify([trials,plan]),before);
}
assert(impossible>0);
for(const bad of [-1,3001,NaN,1.2,"5"])assert.throws(()=>allocateOpening([],{},[],bad,true),RangeError);
console.log({evaluated,impossible});
