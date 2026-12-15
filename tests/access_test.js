const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {accessPlan}=require("../src/access_plan");
const names=["Harbor","Valley","Ridge"];
const services=access("Harbor",24).map(x=>x.name);
const setup=[[0,4,6],[4,0,5],[6,5,0]],transit=[[0,3,2],[3,0,4],[2,4,0]];
// Independent binary mask per potential partner, deduplicating local-only assignments.
function enumerate(input){
 const {origin,required,delay,outage}=input,home=names.indexOf(origin);
 const all=[];
 for(let partner=0;partner<3;partner++){
  for(let mask=0;mask<2**required.length;mask++){
   if((mask===0)!==(home===partner))continue;
   let cost=setup[home][partner],ready=0;
   for(const [i,service] of required.entries()){
    const destination=(mask>>i)&1?partner:home;
    const site=names[destination],s=access(site,24).find(x=>x.name===service);
    if(outage===site||s.hours===null){cost=Infinity;break;}
    cost+=s.cost;
    ready=Math.max(ready,s.hours+transit[home][destination]+(destination===home?0:delay));
   }
   if(Number.isFinite(cost))all.push([cost,ready]);
  }
 }
 return all.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
}
let count=0;
for(const origin of names)for(const outage of [null,...names])for(let mask=1;mask<=7;mask++)
 for(const delay of [0,3,12])for(const deadline of [8,12,24,27,48])for(const budget of [0,22,26,38,39,40]){
 const required=services.filter((_,i)=>mask&(1<<i));
 const input={origin,outage,required,delay,deadline,budget};
 const out=accessPlan(input,access),all=enumerate(input);
 const expected=all.find(([c,h])=>c<=budget&&h<=deadline);
 assert.equal(out.combinations,all.length);
 assert.equal(out.minimumOnTimeCost,all.find(([,h])=>h<=deadline)?.[0]??null);
 const selected=out.selected;
 assert.deepEqual(selected?[selected.cost,selected.ready]:undefined,expected);
 if(selected){
   assert.deepEqual(selected.items.map(s=>s.name),required);
   assert(selected.items.every(s=>s.site!==outage));
   assert.equal(selected.cost,selected.items.reduce((n,s)=>n+s.cost,selected.fee));
 }
 const frontier=all.filter(([,h],i)=>all.slice(0,i).every(([,prev])=>prev>h));
 assert.deepEqual(out.frontier.map(p=>[p.cost,p.ready]),frontier);
 count++;
}
const standard={origin:"Valley",outage:null,required:services,delay:0,deadline:24,budget:40};
for(const bad of [{required:[]},{required:["anything"]},{required:[services[0],services[0]]},{delay:-1},{budget:NaN},{deadline:0},{outage:"X"}])
 assert.throws(()=>accessPlan({...standard,...bad},access));
const missing=accessPlan(standard,(site,h)=>access(site,h).filter(s=>site==="Harbor"||s.name!=="Ultrasound").map(s=>s.name==="Ultrasound"?{...s,cost:null}:s));
assert.deepEqual(missing.missing,["Ultrasound"]);
assert.equal(missing.selected,null);
console.log(count,"network comparisons passed, plus invalid inputs and missing cost");
