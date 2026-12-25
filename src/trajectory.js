"use strict";
// Fictional encounters. Review text belongs to the scenario author, never the solver.
const cases = [
  {name:"Aster",seed:19,visits:[
    [12, 12, "Pending", "Two possibilities open · dating variation and growth variation"],
    [20, 18, "Available", "Dating reviewed · growth variation still open"],
    [26, null, "Repeat pending", "Review remains open · scan unavailable"],
    [30, 30, "Available", "Both possibilities revisited · no conclusion"]
  ]},
  {name:"Clover",seed:73,visits:[
    [12, 13, "Unavailable", "Blood-related question open · no result"],
    [18, 21, "Pending", "Review deferred · awaiting report"],
    [24, 26, "Available", "Report reviewed · alternative explanations remain open"],
    [32, 33, "Available", "Reassessment documented · no conclusion"]
  ]}
];
const defaults={drift:0,spread:0.5,noise:0.8,onset:32};
const bounds={drift:[-0.5,0.5],spread:[0,1],noise:[0,2],onset:[12,40]};
function simulate(person,index,count=2000,settings=defaults){
  if(Object.keys(settings).length!==Object.keys(defaults).length)throw Error("Unknown control");
  for(const [key,[low,high]] of Object.entries(bounds)){
    const x=settings[key];
    if(!Number.isFinite(x)||x<low||x>high||(key==="onset"&&!Number.isInteger(x)))throw Error("Invalid "+key);
  }
  if(!Number.isInteger(index)||index<0||index>=person.visits.length||
     !Number.isInteger(count)||count<1||count>10000) throw Error("Invalid scenario");
  const history=person.visits.slice(0,index+1);
  const now=history.at(-1)[0];
  const scans=history.filter(v=>v[1]!==null);
  if(!scans.length)return {history,now,band:[],count:0};
  const [start,level]=scans.at(-1);
  const slope=scans.length===1?1:(level-scans[0][1])/(start-scans[0][0]);
  let state=person.seed;
  function noise(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296-0.5;
  }
  const paths=Array.from({length:count},()=>({value:level,rate:slope+settings.spread*noise()}));
  const band=[];
  for(let week=start;week<=40;week++){
    if(week>start) for(const p of paths)p.value+=p.rate+settings.noise*noise()+(week>Math.max(now,settings.onset)?settings.drift:0);
    const sorted=paths.map(p=>p.value).sort((a,b)=>a-b);
    band.push([week,...[0.1,0.5,0.9].map(q=>sorted[Math.floor(q*(count-1))])]);
  }
  return {history,now,band,count};
}
// Each row is a distinct resource, never a substitute for another.
const sites={
 Harbor:[["Blood pressure check",1,1],["Blood count",5,8],["Ultrasound",16,24]],
 Valley:[["Blood pressure check",1,1],["Blood count",7,36],["Ultrasound",null,null]],
 Ridge:[["Blood pressure check",2,2],["Blood count",9,4],["Ultrasound",24,8]]
};
function access(site,windowHours){
  if(!Object.hasOwn(sites,site)||!Number.isInteger(windowHours)||windowHours<1||windowHours>168)
    throw Error("Invalid site or time window");
  return sites[site].map(([name,cost,hours])=>({name,cost,hours,
    status:hours===null?"Unavailable":hours<=windowHours?"Within window":"Late"}));
}
if(typeof module!=="undefined")module.exports={cases,simulate,access,defaults,bounds};


// Score each new scan once, using only the encounters available immediately before it.
function replay(person,index,settings=defaults){
  const scores=[];
  for(let j=1;j<=index;j++){
    const [week,observed]=person.visits[j];
    if(observed===null)continue;
    const prefix={...person,visits:person.visits.slice(0,j)};
    const prior=simulate(prefix,j-1,2000,settings);
    const point=prior.band.find(row=>row[0]===week);
    if(!point)continue;
    const [,low,median,high]=point;
    scores.push({from:prior.now,week,observed,median,error:Math.abs(observed-median),inside:observed>=low&&observed<=high});
  }
  return scores;
}
if(typeof module!=="undefined")module.exports.replay=replay;

// Walk-forward comparison. Selection never sees the target scan.
function challenge(person,index){
  const rows=[];
  const losses=[0,0];
  const history=person.visits.slice(0,index+1).filter(v=>v[1]!==null);
  for(let i=1;i<history.length;i++){
    const [week,actual]=history[i];
    const [lastWeek,lastValue]=history[i-1];
    const trend=i===1?1:(lastValue-history[0][1])/(lastWeek-history[0][0]);
    const guesses=[lastValue+trend*(week-lastWeek),lastValue+(week-lastWeek)];
    const selected=losses[1]<losses[0]?1:0;
    const errors=guesses.map(g=>Math.abs(g-actual));
    rows.push({week,selected:selected?"Fixed slope":"Observed slope",prediction:guesses[selected],
      error:errors[selected],observedSlopeError:errors[0],fixedSlopeError:errors[1]});
    errors.forEach((e,k)=>losses[k]+=e);
  }
  return rows;
}
if(typeof module!=="undefined")module.exports.challenge=challenge;
