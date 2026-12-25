"use strict";
function minimumAccess(slots,{credits,cost,limit,minimum}){
 if(!Number.isInteger(minimum)||minimum<0||minimum>500)throw RangeError("Choose a whole minimum from 0 to 500");
 const maximum=Math.min(limit,Math.floor(slots/4),Math.floor(credits/(cost+3)));
 const requiredSlots=4*minimum,requiredCredits=(cost+3)*minimum;
 return {requested:minimum,maximum,feasible:minimum<=maximum,requiredSlots,requiredCredits,
   shortfall:{slots:Math.max(0,requiredSlots-slots),credits:Math.max(0,requiredCredits-credits),
     hospitalOne:Math.max(0,minimum-limit)}};
}
// Paths are assigned to hospitals cyclically, before any observations are scored.
function hospitalOrders(scores,seed,slots,config){
 const {credits,cost,limit}=config;
 const valid=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 if(scores.length!==2000||!valid(credits,0,4000)||!valid(cost,1,5)||!valid(limit,0,500)||
    !valid(slots,0,2000)||!valid(seed,0,4294967295)||scores.some(x=>!Number.isFinite(x)||x<0))
   throw RangeError("Invalid hospital allocation settings");
 const allocate=typeof module==="undefined"?scanAllocation:require("./joint_models").scanAllocation;
 const {lottery,ranked}=allocate(scores,2000,seed);
 const site=id=>(id-1)%4;
 const price=id=>site(id)===0?cost:1;
 const perCredit=[...lottery].sort((a,b)=>scores[b-1]/price(b)-scores[a-1]/price(a));
 const queues=Array.from({length:4},(_,i)=>ranked.filter(id=>site(id)===i));
 const rotation=lottery[0]%4;
 const rounds=[];
 for(let k=0;k<500;k++)for(let j=0;j<4;j++)rounds.push(queues[(rotation+j)%4][k]);
 function take(order){
   const selected=[],counts=[0,0,0,0];
   let spent=0;
   for(const id of order){
     if(selected.length===slots||spent===credits)break;
     if((site(id)===0&&counts[0]>=limit)||spent+price(id)>credits)continue;
     selected.push(id);
     counts[site(id)]++;
     spent+=price(id);
   }
   return {selected,counts,spent,unusedCredits:credits-spent,unusedSlots:slots-selected.length};
 }
 const orders={lottery:take(lottery),ranked:take(ranked),perCredit:take(perCredit),rounds:take(rounds)};
 if(config.minimum!==undefined&&minimumAccess(slots,config).feasible){
   // Each complete round reserves one case at every site. Fill the remainder once.
   const reserved=new Set(rounds.slice(0,4*config.minimum));
   orders.guaranteed=take([...reserved,...perCredit.filter(id=>!reserved.has(id))]);
   if(orders.guaranteed.counts.some(n=>n<config.minimum))throw Error("Minimum allocation failed");
 }
 return orders;
}

function hospitalStudy(samples,seed,slots,config){
 // Outcomes are used only after the orders and selections are frozen.
 const policies=hospitalOrders(samples.map(s=>s.score),seed,slots,config);
 for(const policy of Object.values(policies)){
   const chosen=new Set(policy.selected);
   const errors=Array.from({length:5},()=>[0,0,0]);
   samples.forEach((s,i)=>{
     const row=chosen.has(i+1)?s.present:s.absent;
     row.forEach((v,m)=>{
       errors[0][m]+=v/2000;
       errors[1+i%4][m]+=v/500;
     });
   });
   policy.errors=errors;
 }
 const access=config.minimum===undefined?{}:{access:minimumAccess(slots,config)};
 return {slots,config,policies,...access};
}
if(typeof module!=="undefined")module.exports={hospitalOrders,hospitalStudy,minimumAccess};

function siteControls(){
 return '<h3>Unequal access across four hospitals</h3>'+
   '<p>Each hospital has 500 synthetic cases. The slot limit above still applies. One scan costs one fictional credit at hospitals 2–4. Change the shared budget and hospital 1 constraints to replay the same paths.</p>'+
   [["credits","Network credits",0,4000,1,500],["cost","Hospital 1 credits per scan",1,5,1,3],["limit","Hospital 1 maximum scans",0,500,5,100],
    ["minimum","Minimum scans per hospital",0,500,1,50]].map(([key,label,min,max,step,value])=>
     '<label class="control">'+label+'<output id="siteValue'+key+'"></output><input type="range" id="siteInput'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>').join("")+
   '<p>Minimum reserves the highest disagreement cases at each hospital, then allocates remaining slots by disagreement per credit. The four comparison orders stay unchanged.</p>'+
   '<div id="siteAccess" aria-live="polite"></div><button id="siteMaximum">Use largest feasible minimum</button>'+
   '<p>Lottery uses shuffled order. Ranked uses disagreement. Per credit divides disagreement by cost. Rounds takes one case per hospital in turn, highest disagreement first. All skip unaffordable scans and respect local limits.</p>'+
   '<label>Show errors for <select id="siteFocus"><option>Network</option><option>Hospital 1</option><option>Hospital 2</option><option>Hospital 3</option><option>Hospital 4</option></select></label>'+
   '<div id="siteResults" aria-live="polite"></div>'+sweepControls()+staffControls();
}
function siteSettings(){
 return Object.fromEntries(["credits","cost","limit","minimum"].map(key=>[key,el("siteInput"+key).valueAsNumber]));
}
function clearSiteStudy(){
 clearSweep();
 clearStaff();
 for(const key of Object.keys(siteSettings()))el("siteInput"+key).oninput=null;
 el("siteFocus").onchange=null;
 el("siteMaximum").onclick=null;
 el("siteAccess").replaceChildren();
 el("siteResults").replaceChildren();
}
function bindSiteStudy(result,samples){
 const focus=el("siteFocus");
 const labels={lottery:"Lottery",ranked:"Ranked",perCredit:"Per credit",rounds:"Rounds",guaranteed:"Minimum"};
 function render(){
   const {policies,access}=result.capacity.hospitals;
   const {shortfall,requested,maximum,requiredSlots,requiredCredits}=access;
   const deficits=[[shortfall.slots,"network slots"],[shortfall.credits,"network credits"],[shortfall.hospitalOne,"additional slots at hospital 1"]]
     .filter(([n])=>n>0).map(([n,label])=>n+" "+label);
   el("siteAccess").innerHTML='<p><b>Largest feasible minimum · '+maximum+' per hospital</b><br>'+
     'Reserving '+requested+' per hospital requires '+requiredSlots+' slots and '+requiredCredits+' credits.<br>'+
     (access.feasible?'Minimum met.':'<span class="warn">Infeasible. Shortfall · '+deficits.join(", ")+'. Minimum results withheld.</span>')+'</p>';
   el("siteMaximum").disabled=requested===maximum;
   const rows=fn=>Object.entries(policies).map(([key,p])=>'<tr><td>'+labels[key]+'</td>'+fn(p).map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("");
   const table=(headers,fn)=>'<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+rows(fn)+'</tbody></table>';
   const {perCredit,rounds}=policies;
   const change=(group,m)=>{
     const value=perCredit.errors[group][m]-rounds.errors[group][m];
     return (value>0?"+":"")+value.toFixed(3);
   };
   const comparison='<h3>Per credit versus rounds</h3><p>Hospital 1 received '+perCredit.counts[0]+
     ' scans under per-credit ranking and '+rounds.counts[0]+' under rounds. Negative changes mean lower absolute error with per-credit ranking, in millimetres.</p>'+
     '<table><thead><tr><th>Size</th><th>Network</th><th>Hospital 1</th></tr></thead><tbody>'+
     ["Head","Abdomen","Femur"].map((name,m)=>'<tr><td>'+name+'</td><td>'+change(0,m)+'</td><td>'+change(1,m)+'</td></tr>').join("")+'</tbody></table>';
   let impact="";
   if(policies.guaranteed){
     const plan=policies.guaranteed;
     const delta=(group,m)=>{
       const d=plan.errors[group][m]-perCredit.errors[group][m];
       return (d>0?"+":"")+d.toFixed(3);
     };
     impact='<h3>Minimum versus per credit</h3><p>Hospital 1 scans · '+perCredit.counts[0]+' → '+plan.counts[0]+
       '<br>Network scans · '+perCredit.selected.length+' → '+plan.selected.length+
       '<br>Negative changes mean lower absolute error with the minimum, in millimetres.</p>'+
       '<table><thead><tr><th>Size</th><th>Network</th><th>Hospital 1</th></tr></thead><tbody>'+
       ["Head","Abdomen","Femur"].map((name,m)=>'<tr><td>'+name+'</td><td>'+delta(0,m)+'</td><td>'+delta(1,m)+'</td></tr>').join("")+'</tbody></table>';
   }
   el("siteResults").innerHTML='<h3>Network use</h3>'+table(["Order","Scans","Spent","Left"],p=>[p.selected.length,p.spent,p.unusedCredits])+
     '<p>Spent and left are in fictional credits.</p><h3>Scans by hospital</h3>'+table(["Order","1","2","3","4"],p=>p.counts)+
     impact+comparison+'<h3>'+focus.value+' · week '+result.capacity.targetWeek+'</h3><p>Mean absolute error in millimetres across all cases in this group, including those without a slot.</p>'+
     table(["Order","Head","Abdomen","Femur"],p=>p.errors[focus.selectedIndex].map(x=>x.toFixed(3)));
 }
 function reprice(){
   const config=siteSettings();
   for(const [key,value] of Object.entries(config))el("siteValue"+key).value=value;
   result.inputs.hospitals=config;
   result.capacity.hospitals=hospitalStudy(samples,result.inputs.seed,result.capacity.budget,config);
   bindSweep(result,samples,reprice);
   bindStaff(result,samples);
   render();
 }
 for(const key of Object.keys(siteSettings()))el("siteInput"+key).oninput=reprice;
 el("siteMaximum").onclick=()=>{
   el("siteInputminimum").value=result.capacity.hospitals.access.maximum;
   reprice();
 };
 focus.onchange=render;
 reprice();
}
