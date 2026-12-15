"use strict";
// Correlation models for monitoring fetal growth, Table 5.
// Columns are exponent, decay per week raised to that exponent, and nugget variance.
const serialParameters={
 "Head circumference":[1.54,.008,.17],
 "Abdominal circumference":[1.56,.006,.29],
 "Femur length":[1.45,.0065,.24],
 "Biparietal diameter":[1.32,.0155,.16],
 "Occipitofrontal diameter":[1.58,.0075,.29]
};
function serialGrowth(metric,history,targets){
 if(!Object.hasOwn(serialParameters,metric)||!history.length||!targets.length||
    history.some(o=>!Number.isFinite(o.score)))throw RangeError("Invalid inputs");
 const [a,b,v]=serialParameters[metric],weeks=history.map(o=>o.week).concat(targets);
 if(weeks.some((w,i)=>!Number.isInteger(w)||w<14||w>40||(i&&w<=weeks[i-1])))throw RangeError("Invalid chronology");
 const n=history.length,L=weeks.map(()=>new Float64Array(weeks.length));
 for(let i=0;i<weeks.length;i++)for(let j=0;j<=i;j++){
   let value=i===j?1:Math.exp(-b*(weeks[i]-weeks[j])**a)/(1+v);
   for(let k=0;k<j;k++)value-=L[i][k]*L[j][k];
   if(i===j&&!(value>0))throw Error("Invalid covariance");
   L[i][j]=i===j?Math.sqrt(value):value/L[j][j];
 }
 const innovations=[];
 for(let i=0;i<n;i++){
   const e=(history[i].score-innovations.reduce((s,x,k)=>s+x*L[i][k],0))/L[i][i];
   if(!Number.isFinite(e))throw Error("Invalid innovation");
   innovations.push(e);
 }
 const factor=L.slice(n).map(row=>Array.from(row.slice(n)));
 const means=L.slice(n).map(row=>innovations.reduce((s,x,k)=>s+x*row[k],0));
 const deviations=factor.map(row=>Math.hypot(...row));
 if(!means.every(Number.isFinite))throw Error("Invalid forecast");
 return {means,deviations,factor};
}
function serialPaths(model,seed,count){
 let state=seed>>>0;
 const uniform=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)+.5)/4294967296;
 return Array.from({length:count},()=>{
   const z=model.means.map(()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform()));
   return model.factor.map((row,i)=>row.reduce((s,v,j)=>s+v*z[j],model.means[i]));
 });
}
function chartSize(chart,week,score){
 const row=chart?.rows?.[week];
 if(!Number.isInteger(week)||!Number.isFinite(score)||Math.abs(score)>3||
    !Array.isArray(row)||row.length!==7||
    !Array.from(row).every((x,i)=>Number.isFinite(x)&&x>0&&(!i||x>row[i-1])))return null;
 const i=Math.min(5,Math.floor(score)+3);
 return row[i]+(score-(i-3))*(row[i+1]-row[i]);
}
if(typeof module!=="undefined")module.exports={serialGrowth,serialPaths,serialParameters,chartSize};
if(typeof document!=="undefined"){
 const get=id=>document.getElementById(id),plot=get("paths");
 for(const metric of Object.keys(serialParameters))get("metric").add(new Option(metric,metric));
 const inputs=[18,23,28].map((week,i)=>{
   const label=document.createElement("label"),node=document.createElement("input"),out=document.createElement("output");
   node.type="range";node.min=-2;node.max=2;node.step=.1;node.value=[-.8,.2,.6][i];
   node.id="week"+week;label.className="control";label.append("Week "+week,out,node);
   get("history").append(label);return {node,out,week};
 });
 let seed=207;
 function draw(){
   const history=[];
   for(const {node,out,week} of inputs){
     node.disabled=week< +get("earliest").value;
     out.value=node.disabled?"Excluded":(+node.value).toFixed(1);
     if(!node.disabled)history.push({week,score:+node.value});
   }
   const targets=[30,32,34,36,38,40],model=serialGrowth(get("metric").value,history,targets);
   const paths=serialPaths(model,seed,32);
   plot.replaceChildren();
   function add(tag,attrs,text){
     const el=document.createElementNS(plot.namespaceURI,tag);
     for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
     if(text!==undefined)el.textContent=text;
     plot.append(el);
   }
   const simultaneous=get("scope").value==="all";
   const widthFactor=simultaneous?2.64:1.96;
   get("intervalLabel").textContent=simultaneous?"Six-visit band":"95% model interval";
   get("intervalHelp").textContent=simultaneous?
     "Shading targets at least 95% coverage across all six scheduled future observations together under the Gaussian model. The Bonferroni adjustment uses 2.64 standard deviations on each side. Coverage between visits is unknown.":
     "Shading covers the central 95% of the model at each future week separately. A whole trajectory can leave this band more often.";
   const bound=Math.max(3,Math.ceil(Math.max(...paths.flat().map(Math.abs),...model.means.map((m,i)=>Math.abs(m)+widthFactor*model.deviations[i]))));
   const physical=get("scale").value==="size",chart=serialChart[get("metric").value];
   const metric=get("metric").value;
   ["refWidth","refLength","refPerimeter"].forEach((id,i)=>get(id).href=serialChart[headAxes[i]].source);
   const updateGuide=()=>{
     const visit=+get("future").value,index=targets.indexOf(visit);
     const sizes=[-1,0,1].map(sign=>chartSize(chart,visit,model.means[index]+sign*widthFactor*model.deviations[index]));
     const body=()=>drawGuide(metric,visit,sizes,chartSize(chart,40,0),chart.source,simultaneous);
     const head=()=>showHead(metric,visit,sizes);
     get("rotation").oninput=body;
     get("headAngle").oninput=get("heightRatio").oninput=get("branch").onchange=head;
     body();head();showBrainReference(visit);
   };
   get("future").oninput=updateGuide;
   updateGuide();
   get("physical").hidden=!physical;
   get("chartSource").href=chart.source;
   get("sizes").replaceChildren();
   const fmt=value=>value===null?"UNKNOWN":value.toFixed(1);
   const map=(week,v)=>physical?chartSize(chart,week,v):v;
   const max=physical?Math.ceil(Math.max(...Object.values(chart.rows).map(r=>r[6]))/20)*20:bound;
   const min=physical?0:-bound;
   const x=w=>72+(w-18)*22,y=v=>305-280*(v-min)/(max-min);
   plot.setAttribute("aria-label",(physical?"Chart size in millimetres":"Standardized size")+" by gestational week, 32 simulated paths");
   const ticks=physical?4:2*bound;
   for(let j=0;j<=ticks;j++){
     const i=min+(max-min)*j/ticks;
     add("line",{x1:72,x2:556,y1:y(i),y2:y(i),stroke:i?"#305259":"#789395"});
     add("text",{x:56,y:y(i)+6,"text-anchor":"end"},i);
   }
   for(const w of [18,23,28,32,36,40])add("text",{x:x(w),y:335,"text-anchor":"middle"},w);
   const project=values=>values.map((v,i)=>{
     const size=map(targets[i],v);
     return size===null?null:[x(targets[i]),y(size)];
   });
   function segments(points,render){
     let run=[];
     for(const point of [...points,null]){
       if(point)run.push(point);
       else{if(run.length>1)render(run);run=[]}
     }
   }
   const outline=sign=>project(model.means.map((m,i)=>m+sign*widthFactor*model.deviations[i]));
   const lower=outline(-1),upper=outline(1);
   segments(upper.map((p,i)=>p&&lower[i]?[p,lower[i]]:null),run=>{
     add("polygon",{points:run.map(r=>r[0]).concat(run.map(r=>r[1]).reverse()).join(" "),fill:"#28575d"});
   });
   let missing=0;
   for(const values of paths){
     const points=project(values);
     missing+=points.filter(p=>!p).length;
     segments(points,run=>add("polyline",{points:run.join(" "),fill:"none",stroke:"#87c9ef",opacity:.34}));
   }
   segments(project(model.means),run=>add("polyline",{points:run.join(" "),fill:"none",stroke:"#95ffda","stroke-width":4}));
   for(const o of history){
     const v=map(o.week,o.score);
     if(v!==null)add("circle",{cx:x(o.week),cy:y(v),r:7,fill:"#ffc289"});
   }
   get("coverage").textContent=physical?"Approximate chart scale · "+missing+" of 192 simulated points unavailable. Gaps are left open. See the chart equivalents below.":"";
   if(physical)targets.forEach((week,i)=>{
     const tr=get("sizes").insertRow();
     tr.insertCell().textContent=week;
     for(const sign of [0,-1,1])tr.insertCell().textContent=fmt(map(week,model.means[i]+sign*widthFactor*model.deviations[i]));
   });
   get("rows").replaceChildren();
   targets.forEach((week,i)=>{
     const tr=get("rows").insertRow(),m=model.means[i],d=model.deviations[i];
     for(const v of [week,m.toFixed(3),d.toFixed(3),(m-widthFactor*d).toFixed(2)+" to "+(m+widthFactor*d).toFixed(2)])tr.insertCell().textContent=v;
   });
 }

 get("scope").onchange=get("scale").onchange=get("metric").onchange=get("earliest").onchange=draw;
 for(const {node} of inputs)node.oninput=draw;
 get("repeat").onclick=()=>{seed++;draw()};draw();
}
