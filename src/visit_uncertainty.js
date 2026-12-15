"use strict";

// Sum over hidden outage states that agree with the observed calendar.
// A pre-existing closure masks the state but does not force it to zero.
function persistentWeight(path,calendar,first,site,partner,p,q,c,retain){
 const fresh=partner?[(1-c)*q*q+c*q,(1-c)*q*p,(1-c)*p*q,(1-c)*p*p+c*p]:[q,p];
 let mass=fresh;
 for(let j=first;j<calendar.length;j++){
   const total=mass.reduce((n,x)=>n+x,0);
   mass=mass.map((x,k)=>{
     const a=partner?k>=2:k===1,b=k%2===1;
     if(calendar[j][site-1]&&a!==(path.calendar[j][site-1]===0))return 0;
     if(partner&&calendar[j][partner-1]&&b!==(path.calendar[j][partner-1]===0))return 0;
     return j===first?x:retain*x+(1-retain)*total*fresh[k];
   });
 }
 return mass.reduce((n,x)=>n+x,0);
}

// Each fresh draw mixes independent Bernoulli draws with a common draw.
// Only hospitals with scheduled capacity can suffer a new outage.
function outageCalendars(report,{site,knownThrough,chance,partner=0,shared=0,persistence=0},includeReference=false){
 const {calendar,weeks}=report;
 const first=weeks.indexOf(knownThrough)+1;
 if(!Number.isInteger(site)||site<1||site>4||!Number.isInteger(chance)||chance<0||chance>100||
    !Number.isInteger(partner)||partner<0||partner>4||partner===site||
    !Number.isInteger(shared)||shared<0||shared>100||(!partner&&shared)||
    !Number.isInteger(persistence)||persistence<0||persistence>100||
    calendar.length!==weeks.length-1||first<1||first>=calendar.length||calendar.length>6)
   throw RangeError("Invalid outage assumptions");
 const p=chance/100,q=(100-chance)/100,c=shared/100;
 let paths=[{weight:1,outages:[],calendar:calendar.map(r=>r.slice()),
   ...(partner?{independentWeight:1,partnerOutages:[]}:{})}];
 for(let j=first;j<calendar.length;j++){
   const a=calendar[j][site-1]>0,b=partner&&calendar[j][partner-1]>0;
   if(!a&&!b)continue;
   const next=[];
   for(const path of paths)for(const x of a?[0,1]:[0])for(const y of b?[0,1]:[0]){
     const independent=(a?(x?p:q):1)*(b?(y?p:q):1);
     const joint=a&&b?(1-c)*independent+c*(x===y?(x?p:q):0):independent;
     const weight=path.weight*joint;
     if(!independent||(!weight&&!includeReference))continue;
     const changed=path.calendar.map(row=>row.slice());
     if(x)changed[j][site-1]=0;
     if(y)changed[j][partner-1]=0;
     next.push({weight,calendar:changed,outages:x?[...path.outages,weeks[j]]:path.outages,
       ...(partner?{independentWeight:path.independentWeight*independent,
         partnerOutages:y?[...path.partnerOutages,weeks[j]]:path.partnerOutages}:{})});
   }
   paths=next;
 }
 if(persistence){
   for(const path of paths){
     path.freshWeight=path.weight;
     path.weight=persistentWeight(path,calendar,first,site,partner,p,q,c,persistence/100);
   }
   if(!includeReference)paths=paths.filter(path=>path.weight>0);
 }
 return paths;
}

function outageSummary(paths,key,weeks){
 const chanceLessWait={floor:0,hold:0,tie:0},expected={};
 const adaptiveVsHold={less:0,equal:0,more:0,early:0};
 let weight=0,simultaneous=0,consecutive=0;
 const repeats=outages=>outages?.some((week,j)=>j>0&&weeks.indexOf(week)===weeks.indexOf(outages[j-1])+1);
 for(const path of paths){
   weight+=path[key];
   if(repeats(path.outages)||repeats(path.partnerOutages))consecutive+=path[key];
   if(path.partnerOutages?.some(w=>path.outages.includes(w)))simultaneous+=path[key];
   const change=path.adaptive.waitWeeks-path.hold.waitWeeks;
   adaptiveVsHold[change<0?"less":change>0?"more":"equal"]+=path[key];
   if(path.adaptive.weekly.some(w=>w.decision.reason==="minimum"))adaptiveVsHold.early+=path[key];
   const diff=path.floor.waitWeeks-path.hold.waitWeeks;
   chanceLessWait[diff>0?"hold":diff<0?"floor":"tie"]+=path[key];
 }
 if(Math.abs(weight-1)>1e-10)throw Error("Calendar weights do not sum to one");
 for(const rule of ["floor","hold","adaptive"]){
   const avg=expected[rule]={recovered:0,waiting:0,waitWeeks:0,spent:0,maximumWaiting:0,
     metrics:[0,1,2].map(()=>({error:0,width:0,inside:0}))};
   const ordered=paths.filter(p=>p[key]>0).sort((a,b)=>a[rule].waiting-b[rule].waiting);
   const masses=new Map();
   for(const path of ordered){
     const count=path[rule].waiting;
     masses.set(count,(masses.get(count)??0)+path[key]);
   }
   let tail=0;
   avg.exceedance=Array.from(masses).reverse().map(([count,mass])=>{
     const point={count,above:tail};
     tail+=mass;
     return point;
   }).reverse();
   let cumulative=0;
   for(const path of ordered){
     const score=path[rule],w=path[key];
     cumulative+=w;
     if(cumulative>=0.95-1e-12&&avg.percentile95===undefined)avg.percentile95=score.waiting;
     avg.maximumWaiting=score.waiting;
     for(const k of ["recovered","waiting","waitWeeks","spent"])avg[k]+=w*score[k];
     score.metrics.forEach((a,m)=>{
       for(const k of ["error","width","inside"])avg.metrics[m][k]+=a[k]*w;
     });
   }
 }
 return {expected,chanceLessWait,simultaneous,consecutive,adaptiveVsHold};
}

function* outageStudy(inputs,report,samples,scenario){
 const {sharedRecoveryPlan:plan,queueOutcomes:outcomes}=typeof module==="undefined"?
   {sharedRecoveryPlan,queueOutcomes}:require("./visit_recovery");
 const trace=typeof module==="undefined"?visitTrace:require("./visit_access").visitTrace;
 const config=report.recovery;
 if(config?.site!==0||samples.length!==2000)throw RangeError("Run shared recovery first");
 const paths=outageCalendars(report,scenario,true);
 const cache=samples.map(()=>new Map());
 const empty=()=>[0,1,2].map(()=>({error:0,width:0,inside:0}));
 let lastYield=performance.now();
 for(const [index,path] of paths.entries()){
   for(const rule of ["floor","hold","adaptive"]){
     const replay=plan(inputs.seed,{...report,calendar:path.calendar},config.reserve,config.resources,
       rule,config.minimum,rule==="floor"?null:config.hold);
     const score=path[rule]={...outcomes(replay,report.weeks),metrics:empty(),
       weekly:replay.rows.map(r=>({week:r.week,missed:r.missed.length,recovered:r.recovered.length,
         waiting:r.waiting,spent:r.budget.spent,served:r.budget.sites.map(s=>s.served),...(r.budget.decision?{decision:r.budget.decision}:{})}))};
     for(const [i,sample] of samples.entries()){
       if(i%500===0&&(index<3||performance.now()-lastYield>28)){yield {current:index+1,total:paths.length};lastYield=performance.now();}
       const mask=replay.masks[i+1],key=mask.join();
       if(!cache[i].has(key)){
         const forecast=trace(inputs,sample,mask).at(-1).forecast;
         cache[i].set(key,forecast.map(({mean,low,high},m)=>{
           const truth=sample.truth.at(-1)[m];
           return {error:Math.abs(mean-truth),width:high-low,inside:Number(low<=truth&&truth<=high)};
         }));
       }
       cache[i].get(key).forEach((a,m)=>{
         score.metrics[m].error+=a.error/2000;
         score.metrics[m].width+=a.width/2000;
         score.metrics[m].inside+=a.inside;
       });
     }
   }
 }
 const summary=outageSummary(paths,"weight",report.weeks);
 const reference=scenario.partner?{independent:outageSummary(paths,"independentWeight",report.weeks)}:{};
 if(scenario.persistence)reference.fresh=outageSummary(paths,"freshWeight",report.weeks);
 return {scenario:{...scenario},batch:inputs.batch,seed:inputs.seed,paths,...summary,...reference,
   units:"Chance, shared draw frequency and persistence are percentages per visit. Consecutive means at least one hospital loses scheduled slots at adjacent future visits. Simultaneous means at least one joint additional outage. Percentile95 counts pending appointments. Weights and chances of less waiting are fractions. Waiting time in appointment-weeks. Final errors and widths in millimetres. Inside counts out of 2000."};
}
if(typeof module!=="undefined")module.exports={outageCalendars,outageStudy};

function backlogChart(result){
 const cases=[(result.fresh??result.independent).expected,result.expected];
 const max=Math.max(1,...cases.flatMap(r=>[r.floor.maximumWaiting,r.hold.maximumWaiting,r.adaptive.maximumWaiting]));
 const x=n=>54+326*n/max,y=p=>170-145*p;
 function curve(a,color,dash){
   const d=a.exceedance.map(p=>"H"+x(p.count)+"V"+y(p.above)).join("");
   return '<path d="M54 25'+d+'H380" stroke="'+color+'" fill="none" stroke-width="3" '+(dash?'stroke-dasharray="7 5"':'')+'/>';
 }
 return '<p>Chance of more pending appointments than the count below. Solid lines use the selected mix. Dashed lines use fresh draws each visit.</p>'+
   '<svg role="img" aria-label="Probability of exceeding each pending appointment count" viewBox="0 0 410 216" font-size="15" fill="#eff6ee">'+
   [0,.5,1].map(p=>'<text x="49" y="'+(y(p)+5)+'" text-anchor="end">'+(100*p)+'%</text><path stroke="#47646a" d="M54 '+y(p)+'H380"/>').join("")+
   [...new Set([0,Math.round(max/2),max])].map(n=>'<text x="'+x(n)+'" y="197" text-anchor="middle">'+n+'</text>').join("")+
   [1,0].map(i=>curve(cases[i].floor,"#9debc8",!i)+curve(cases[i].hold,"#ffc289",!i)+curve(cases[i].adaptive,"#9cbfff",!i)).join("")+
   '</svg><p><span style="color:#9debc8">Floor · green</span> &nbsp; <span style="color:#ffc289">Hold · orange</span> &nbsp; <span style="color:#9cbfff">Adaptive · blue</span>. Curves can overlap.</p>';
}
function outageControls(){
 return '<div id="outagePanel" hidden><h3>Uncertain future access</h3>'+
   '<p>After the last known week, each remaining scheduled visit at a selected hospital can lose all its regular slots. This creates extra missed appointments. The probabilities are fictional. All rules see the same calendar as it unfolds.</p>'+
   '<label>Hospital <select id="outageSite"><option>1</option><option>2</option><option>3</option><option>4</option></select></label> '+
   '<label>Second hospital <select id="outagePartner"><option value="0">None</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label>'+
   '<div id="outagePair" hidden><p>Both hospitals keep the same individual outage chance. On weeks with both open, they either share one outage draw or draw independently. The comparison keeps the individual chance fixed.</p>'+
   '<label>Chance of sharing the draw in percent <input id="outageShared" type="number" value="50" min="0" max="100" required></label></div>'+
   '<label>Known through week <select id="outageThrough"></select></label> '+
   '<label>Outage chance in percent <input id="outageChance" type="number" value="25" min="0" max="100" required></label>'+
   '<label>Chance of repeating the prior pattern in percent <input id="outagePersistence" type="number" value="0" min="0" max="100" required></label>'+
   '<p>The first future visit draws a new pattern. Later visits either repeat the entire pattern, including normal service, or draw again. A known closure hides the underlying pattern. The individual outage chance stays fixed.</p>'+
   '<button id="outageRun">Compare future calendars</button><div id="outageResult" aria-live="polite"></div></div>';
}
let outageRevision=0;
function clearOutages(){
 outageRevision++;
 el("outagePanel").hidden=true;
 el("outagePersistence").oninput=null;
 el("outagePartner").onchange=el("outageShared").oninput=null;
 el("outageSite").onchange=el("outageThrough").onchange=el("outageChance").oninput=el("outageRun").onclick=null;
 el("outageResult").replaceChildren();
}
function bindOutages(inputs,report,samples,table){
 const config=report.recovery,run=el("outageRun"),out=el("outageResult");
 const persistence=el("outagePersistence");
 const partner=el("outagePartner"),shared=el("outageShared");
 const site=el("outageSite"),through=el("outageThrough"),chance=el("outageChance");
 through.replaceChildren(...report.weeks.slice(0,-2).map(w=>new Option(w,w)));
 through.selectedIndex=Math.min(1,through.options.length-1);
 el("outagePanel").hidden=false;
 function reset(){
   outageRevision++;
   config.uncertainty=null;
   if(partner.value===site.value)partner.value="0";
   for(const item of partner.options)item.disabled=item.value===site.value;
   shared.disabled=el("outagePair").hidden=partner.value==="0";
   run.disabled=!persistence.validity.valid||!chance.validity.valid||(!shared.disabled&&!shared.validity.valid);
   out.textContent=run.disabled?"Choose a whole percentage from 0 to 100.":"";
 }
 reset();
 persistence.oninput=partner.onchange=shared.oninput=site.onchange=through.onchange=chance.oninput=reset;
 function draw(){
   const result=config.uncertainty;
   if(!result)return;
   const {paths,expected,chanceLessWait:c}=result;
   const metric=el("visitMetric"),m=metric.selectedIndex;
   const fmt=x=>x.toFixed(2),pct=x=>fmt(100*x)+"%";
   const rows=[expected.floor,expected.hold,expected.adaptive],names=["Floor","Hold","Adaptive"];
   const active=paths.filter(p=>p.weight>0);
   const fresh=result.fresh,adapt=result.adaptiveVsHold;
   const temporal=fresh?'<h3>Disruptions across visits</h3>'+
     '<p>Chance of consecutive additional outages at the same hospital · fresh '+pct(fresh.consecutive)+' · selected persistence '+pct(result.consecutive)+'. Both use the same hospital sharing setting.</p>'+
     '<p>Expected pending appointments, total waiting in appointment-weeks and 95th percentile of pending appointments.</p>'+
     table(["Rule","Pending","Wait","95th"],["floor","hold","adaptive"].flatMap((rule,i)=>[fresh,result].map((v,j)=>{
       const a=v.expected[rule];return [names[i]+"<br>"+(j?"Repeat":"Fresh"),fmt(a.waiting),fmt(a.waitWeeks),a.percentile95];
     })))+backlogChart(result)+
     '<p>'+metric.selectedOptions[0].textContent+' · fresh → selected persistence in millimetres</p>'+
     table(["Rule","Error","Width"],["floor","hold","adaptive"].map((rule,i)=>{
       const a=fresh.expected[rule].metrics[m],b=rows[i].metrics[m];
       return [names[i],fmt(a.error)+" → "+fmt(b.error),fmt(a.width)+" → "+fmt(b.width)];
     })):"";
   const reference=result.independent;
   const joint=fresh??result;
   const pair=reference?'<h3>Shared outage risk</h3><p>This comparison draws a fresh pattern every visit.</p>'+
     '<p>Chance of at least one simultaneous outage · independent '+pct(reference.simultaneous)+' · selected mix '+pct(joint.simultaneous)+'.</p>'+
     '<p>Pending appointments · mean and 95th percentile. In at least 95% of outcomes the backlog stays at or below that count at the final forecast.</p>'+
     table(["Rule","Draws","Mean","95th"],["floor","hold","adaptive"].flatMap((rule,i)=>[reference,joint].map((v,j)=>{
       const a=v.expected[rule];return [names[i],j?"Mix":"Separate",fmt(a.waiting),a.percentile95];
     })))+
     (fresh?'':backlogChart(result))+'<p>'+metric.selectedOptions[0].textContent+' · independent → selected mix in millimetres</p>'+
     table(["Rule","Error","Width"],["floor","hold","adaptive"].map((rule,i)=>{
       const a=reference.expected[rule].metrics[m],b=joint.expected[rule].metrics[m];
       return [names[i],fmt(a.error)+" → "+fmt(b.error),fmt(a.width)+" → "+fmt(b.width)];
     })):"";
   out.innerHTML=temporal+pair+'<p>Batch '+result.batch+' · '+active.length+' possible calendars. Expected pending appointments and total waiting in appointment-weeks. Worst shows the largest pending count among positive-probability calendars.</p>'+
     table(["Rule","Pending","Wait","Worst"],rows.map((r,i)=>[names[i],fmt(r.waiting),fmt(r.waitWeeks),r.maximumWaiting]))+
     '<p>Adaptive releases early in '+pct(adapt.early)+' of modeled outcomes. Compared with Hold, total waiting is lower in '+pct(adapt.less)+', unchanged in '+pct(adapt.equal)+' and higher in '+pct(adapt.more)+'.</p>'+
     '<p>Chance of less waiting · Floor '+pct(c.floor)+' · Hold '+pct(c.hold)+' · tied '+pct(c.tie)+'.</p>'+
     '<p>'+metric.selectedOptions[0].textContent+' · expected final absolute error and interval width in millimetres. Inside shows the expected share within the nominal 80% interval.</p>'+
     table(["Rule","Error","Width","Inside"],rows.map((r,i)=>{
       const a=r.metrics[m];return [names[i],fmt(a.error),fmt(a.width),pct(a.inside/2000)];
     }))+
     '<p>Pending appointments by additional outage weeks'+(reference?' at hospital '+site.value+' / hospital '+partner.value:'')+
       (active.length>16?' · 16 most probable calendars shown. Export includes every calendar.':'')+'</p>'+
     table(["Weeks","Chance","Floor / Hold / Adaptive"],active.sort((a,b)=>b.weight-a.weight).slice(0,16).map(p=>[
       (p.outages.join(", ")||"None")+(reference?" / "+(p.partnerOutages.join(", ")||"None"):""),pct(p.weight),[p.floor.waiting,p.hold.waiting,p.adaptive.waiting].join(" / ")]));
 }
 run.onclick=async()=>{
   const revision=outageRevision;
   run.disabled=true;
   const g=outageStudy(inputs,report,samples,{site:Number(site.value),knownThrough:Number(through.value),chance:chance.valueAsNumber,
     persistence:persistence.valueAsNumber,partner:Number(partner.value),shared:shared.disabled?0:shared.valueAsNumber});
   let step=g.next();
   while(!step.done){
     out.textContent="Calendar "+step.value.current+" of "+step.value.total;
     await new Promise(resolve=>setTimeout(resolve,0));
     if(revision!==outageRevision)return;
     step=g.next();
   }
   config.uncertainty=step.value;
   draw();
 };
 return draw;
}
