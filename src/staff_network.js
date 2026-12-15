"use strict";
const networkRoads=[[1,2,10],[2,3,20],[3,4,30],[1,3,25],[2,4,35]];
function networkPaths(closed){
 const key=(a,b)=>a+"-"+b;
 const names=networkRoads.map(([a,b])=>key(a,b));
 if(!Array.isArray(closed)||new Set(closed).size!==closed.length||closed.some(x=>!names.includes(x)))
   throw RangeError("Unknown or duplicate road closure");
 const paths=Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>i===j?{distance:0,via:[i+1]}:null));
 for(const [a,b,distance] of networkRoads){
   if(closed.includes(key(a,b)))continue;
   paths[a-1][b-1]={distance,via:[a,b]};
   paths[b-1][a-1]={distance,via:[b,a]};
 }
 for(let k=0;k<4;k++)for(let i=0;i<4;i++)for(let j=0;j<4;j++){
   const left=paths[i][k],right=paths[k][j];
   if(!left||!right)continue;
   const distance=left.distance+right.distance;
   if(distance<(paths[i][j]?.distance??Infinity))
     paths[i][j]={distance,via:[...left.via,...right.via.slice(1)]};
 }
 return paths;
}

// Residual paths can reassign an earlier transfer when a later recipient has fewer options.
function networkLedger(capacity,counts,settings,paths){
 const {fee,radius,deadline,delay}=settings;
 const residual=Array.from({length:10},()=>new Int32Array(10));
 const source=8,sink=9;
 for(let i=0;i<4;i++){
   residual[source][i]=Math.max(0,capacity[i]-counts[i]);
   residual[i+4][sink]=Math.max(0,counts[i]-capacity[i]);
   for(let j=0;j<4;j++){
     const p=paths[i][j];
     if(i!==j&&p&&p.distance<=radius&&delay+p.distance<=deadline)
       residual[i][j+4]=Math.min(capacity[i],counts[j]);
   }
 }
 let shared=0;
 while(true){
   const parent=new Int8Array(10).fill(-1),queue=[source];
   parent[source]=source;
   for(let k=0;k<queue.length&&parent[sink]<0;k++){
     const u=queue[k];
     for(let v=0;v<10;v++)if(parent[v]<0&&residual[u][v]>0){
       parent[v]=u;queue.push(v);
     }
   }
   if(parent[sink]<0)break;
   let units=Infinity;
   for(let v=sink;v!==source;v=parent[v])units=Math.min(units,residual[parent[v]][v]);
   for(let v=sink;v!==source;v=parent[v]){
     residual[parent[v]][v]-=units;
     residual[v][parent[v]]+=units;
   }
   shared+=units;
 }
 const transfers=[];
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
   const units=residual[j+4][i];
   if(!units)continue;
   const {distance,via}=paths[i][j];
   transfers.push({from:i+1,to:j+1,via,distance,minutes:distance+delay,units,credits:units*fee});
 }
 return {transfers,shared,transferCost:shared*fee,spare:capacity.map((_,i)=>residual[source][i]),
   unmet:counts.map((_,j)=>residual[j+4][sink])};
}

function networkStudy(evaluate,staffed,config,capacity,sharing,bounds,settings,closed){
 const solve=typeof module==="undefined"?corridorStudy:require("./staff_routes").corridorStudy;
 function scenario(blocked){
   const paths=networkPaths(blocked);
   return {...solve(evaluate,staffed,config,capacity,sharing,bounds,settings,
     counts=>networkLedger(capacity,counts,settings,paths)),paths};
 }
 const open=scenario([]);
 return {roads:networkRoads,closed:[...closed],open,current:closed.length?scenario(closed):open};
}
if(typeof module!=="undefined")module.exports={networkPaths,networkLedger,networkStudy,networkRoads};

function networkControls(){
 return '<h3>Alternative routes and road closures</h3>'+
   '<p>This comparison uses a separate fictional road network. The distance limit applies to the entire trip. Preparation is counted once. Passing a hospital uses no local staff. Roads have no traffic or throughput limit.</p>'+
   '<div id="networkDiagram"></div><p>Select roads to close in both directions. Distances are in kilometres.</p>'+
   '<div style="display:flex;gap:10px;flex-wrap:wrap">'+networkRoads.map(([a,b])=>
     '<label><input type="checkbox" style="width:auto" id="blockRoad'+a+b+'"> '+a+'–'+b+'</label>').join("")+
   '</div><button id="openRoads">Reopen all roads</button><div id="networkResult" aria-live="polite"></div>';
}
function roadClosures(handler){
 const closed=[];
 for(const [a,b] of networkRoads){
   const input=el("blockRoad"+a+b);
   input.onchange=handler;
   if(input.checked)closed.push(a+"-"+b);
 }
 el("openRoads").onclick=handler?()=>{
   for(const [a,b] of networkRoads)el("blockRoad"+a+b).checked=false;
   handler();
 }:null;
 return closed;
}
function renderNetwork(study,table){
 const {open,current,closed,roads}=study.network;
 const xy=[[35,114],[215,26],[215,202],[395,114]];
 const used=new Set();
 for(const t of current.transfers??[])for(let i=1;i<t.via.length;i++)
   used.add([t.via[i-1],t.via[i]].sort().join("-"));
 el("networkDiagram").innerHTML='<svg viewBox="0 0 430 230" role="img" aria-label="Fictional roads and hospital numbers" font-size="20" text-anchor="middle">'+
   roads.map(([a,b,d])=>{
     const [x,y]=xy[a-1],[u,v]=xy[b-1],key=a+"-"+b,off=closed.includes(key);
     const color=off?"#ff937c":used.has(key)?"#93e4c2":"#82a2b0";
     return '<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+color+'" stroke-width="4" '+(off?'stroke-dasharray="8 7"':'')+'/>'+
       '<text x="'+((x+u)/2)+'" y="'+((y+v)/2+6)+'" stroke="#163136" stroke-width="9" paint-order="stroke" fill="'+color+'">'+d+'</text>';
   }).join("")+xy.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="20" fill="#e3efeb"/><text x="'+x+'" y="'+(y+7)+'" fill="#102629">'+(i+1)+'</text>').join("")+
   '</svg><p>Green · used &nbsp; Blue · available road &nbsp; Dashed · closed</p>';
 el("openRoads").disabled=!closed.length;
 const cases=[["Open",open],["Selected",current]];
 el("networkResult").innerHTML=table(["Roads","Scans","Shared","Max"],cases.map(([name,c])=>[name,c.plan?.scans??"—",c.shared??"—",c.maximum]))+
   '<p>Max is the largest feasible minimum per hospital. The open case keeps the same deadline, fees and staffing.</p>'+
   (current.plan?'<p>'+current.plan.spent+' credits spent, including '+current.transferCost+' on transfers.</p>'+
     (current.transfers.length?table(["Path","Units","Minutes"],current.transfers.map(t=>[t.via.join(" → "),t.units,t.minutes])):"<p>No transfers used.</p>")+
     '<p>Network mean absolute error in millimetres</p>'+
     table(["Roads","Head","Abdomen","Femur"],cases.map(([name,c])=>[name,...c.plan.errors[0].map(x=>x.toFixed(3))])):
     '<p class="warn">Minimum unavailable. Unfilled units after matching reachable donors · '+current.shortfall.unreachable.reduce((s,n)=>s+n,0)+
     '. Additional credits · '+current.shortfall.credits+'.<br>Other shortfalls · '+current.shortfall.slots+' staffed slots, '+current.shortfall.hospitalOne+' hospital 1 slots, '+current.shortfall.sharing+' shared units. Shortfalls may overlap.</p>');
}
