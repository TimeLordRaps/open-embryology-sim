"use strict";
function flowWeek(table,week){
 if(!Number.isInteger(week)||week<19||week>34)return null;
 const row=table[week-19];
 if(row?.length!==6||row[0]!==week||!row.slice(1).every(x=>Number.isFinite(x)&&x>0))return null;
 const [,a,b,m,c,d]=row;
 if(a>b||b>m||m>c||m>d)return null;
 return {median:m,band:c<=d?[b,c]:null,upper:[c,d]};
}
function compareFlow(table,external){
 const weeks=[20,24,28,32];
 if(external.length!==4)return null;
 const matches=weeks.map((week,i)=>{
   const base=flowWeek(table,week),row=external[i];
   if(!base||row?.length!==5||row[0]!==week||!row.slice(1).every(x=>Number.isFinite(x)&&x>0)||
      row[3]>row[2]||row[2]>row[4])return null;
   return {week,japan:base.median,italy:row[1],norway:row[2],lower:row[3],upper:row[4]};
 });
 if(matches.includes(null))return null;
 const sorted=matches.map(m=>m.japan).sort((a,b)=>a-b);
 const fixed=(sorted[1]+sorted[2])/2;
 const scores=["italy","norway"].map(country=>{
   const error=fn=>matches.reduce((sum,m)=>sum+Math.abs(fn(m)-m[country]),0)/matches.length;
   return {weekly:error(m=>m.japan),constant:error(()=>fixed)};
 });
 return {matches,fixed,scores};
}
if(typeof module!=="undefined")module.exports={flowWeek,compareFlow};
if(typeof document!=="undefined"){
 const get=id=>document.getElementById(id);
 const format=n=>n.toFixed(1);
 // Table 4's Italy and Norway values are quoted from two other studies whose reuse terms are unknown,
 // so they are not redistributed: data/derived/gestation_flow_comparison.js (build_local_data.py).
 const external=derived("gestation_flow_comparison.js",typeof flowComparisonData==="undefined"?undefined:flowComparisonData);
 const comparison=external&&compareFlow(gestationFlowData[1],external);
 if(!external)derivedNotice(get("baseline").parentElement,["gestation_flow_comparison.js"],"Italy and Norway comparison");
 if(comparison){
   get("baseline").textContent="The fixed estimate is "+format(comparison.fixed)+", the median of the four Japanese medians. Neither estimate uses external values for fitting.";
   comparison.scores.forEach(({weekly,constant},i)=>{
     const tr=get("comparison").insertRow();
     for(const v of [i?"Norway":"Italy",weekly.toFixed(3),constant.toFixed(3),
         Math.abs(weekly-constant)<1e-10?"Tie":weekly<constant?"Weekly":"Fixed"])tr.insertCell().textContent=v;
   });
   for(const {week} of comparison.matches){
     const button=document.createElement("button");
     button.textContent="Week "+week;button.value=week;
     button.onclick=()=>{get("week").value=week;draw()};
     get("matchWeeks").append(button);
   }
 }else get("baseline").textContent=external?"UNKNOWN · incomplete or inconsistent comparison data.":"External comparison not included.";
 const draw=()=>{
   const week=Number(get("week").value);
   get("age").value=week;
   const match=comparison?.matches.find(m=>m.week===week);
   for(const button of get("matchWeeks").children)button.setAttribute("aria-pressed",String(+button.value===week));
   get("selectedMatch").textContent=match?
     "Week "+week+" · Japan "+format(match.japan)+" · Italy "+format(match.italy)+" · Norway "+format(match.norway)+" ("+format(match.lower)+"–"+format(match.upper)+")":
     "Week "+week+" · External comparison unavailable. Choose a matched week.";
   const changes=[];
   document.querySelectorAll("svg").forEach((svg,i)=>{
     const id=i?"specific":"total",table=gestationFlowData[i],top=i?200:300;
     svg.replaceChildren();
     const add=(type,attrs,text)=>{
       const e=document.createElementNS(svg.namespaceURI,type);
       for(const [key,v] of Object.entries(attrs))e.setAttribute(key,v);
       if(text!==undefined)e.textContent=text;
       svg.append(e);
     };
     const x=w=>57+(w-19)*24,y=v=>204-180*v/top;
     const rows=Array.from({length:16},(_,j)=>flowWeek(table,19+j));
     const now=flowWeek(table,week),band=get(id+"Band");
     if(!now||rows.includes(null)){
       get(id).textContent="UNKNOWN";band.textContent="Source coverage unavailable.";return;
     }
     get(id).textContent=format(now.median);
     band.className=now.band?"":"warn";
     band.textContent=now.band?"10th–90th percentiles · "+now.band.map(format).join("–"):
       "Band withheld · 90th and 95th percentiles reported as "+now.upper.map(format).join(" and ")+".";
     changes.push(100*(now.median/rows[0].median-1));
     for(let k=0;k<=4;k++){
       const v=top*k/4;
       add("line",{x1:57,x2:417,y1:y(v),y2:y(v),stroke:"#38585c"});
       add("text",{x:47,y:y(v)+5,"text-anchor":"end"},v);
     }
     for(let w=19;w<=34;w+=3)add("text",{x:x(w),y:233,"text-anchor":"middle"},w);
     rows.forEach((r,j)=>{
       const w=19+j,prev=rows[j-1];
       if(r.band&&prev?.band){
         const points=[...prev.band.map(v=>[x(w-1),y(v)]),...r.band.map(v=>[x(w),y(v)]).reverse()];
         add("polygon",{points:points.join(" "),fill:"#245e5c"});
       }
     });
     add("polyline",{points:rows.map((r,j)=>[x(19+j),y(r.median)]).join(" "),fill:"none",stroke:"#9debc8","stroke-width":3});
     add("line",{x1:x(week),x2:x(week),y1:14,y2:204,stroke:"white","stroke-dasharray":"4 4"});
     rows.forEach((r,j)=>add("circle",{cx:x(19+j),cy:y(r.median),r:19+j===week?6:3,fill:r.band?"#9debc8":"#ffc289",stroke:19+j===week?"white":"none"}));
     if(i&&comparison)for(const m of comparison.matches){
       const cx=x(m.week),cy=y(m.italy);
       add("path",{d:"M"+cx+" "+(cy-5)+"l5 5 -5 5 -5 -5Z",fill:"#ffc289",stroke:"#102629"});
       add("rect",{x:cx-5,y:y(m.norway)-5,width:10,height:10,fill:"none",stroke:"#c8b3ff","stroke-width":2});
     }
   });
   const delta=v=>(v>=0?"+":"")+v.toFixed(1)+"%";
   get("change").textContent=changes.length!==2?"Comparison UNKNOWN.":week===19?"Week 19 is the comparison baseline.":
     "From week 19 to week "+week+", the total-flow median changed by "+delta(changes[0])+" and the mass-normalized median by "+delta(changes[1])+".";
 };
 get("week").oninput=draw;draw();
}
