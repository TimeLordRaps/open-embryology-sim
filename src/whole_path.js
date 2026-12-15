"use strict";
const pathScenarios=typeof module==="undefined"?scenarios:require("./velocity").scenarios;

function wholePath(metric,history,step,seed,correlation,startSpread){
 const checkSeed=(seed^0xa511e9b3)>>>0;
 const fit=[],check=[];
 function sample(key,columns){
   return pathScenarios(metric,history,step,key,correlation,startSpread,null,
     (week,values)=>columns.push(values));
 }
 const rows=sample(seed,fit);
 if(!rows.length)return null;
 sample(checkSeed,check);
 // Equal proportional expansion about each empirical interval midpoint.
 const scores=fit[0].map((_,i)=>Math.max(0,...rows.map(({low,high},j)=>{
   const width=high-low;
   if(!(width>0))throw RangeError("Cannot scale a zero-width range");
   return Math.max(low-fit[j][i],fit[j][i]-high)/width;
 })));
 const padding=scores.sort((a,b)=>a-b)[Math.ceil(scores.length*.8)-1];
 for(const r of rows){
   const extra=(r.high-r.low)*padding;
   r.lower=r.low-extra;
   r.upper=r.high+extra;
 }
 function summarize(columns){
   let weekly=0,joint=0;
   const exits=rows.map(()=>0);
   for(let i=0;i<columns[0].length;i++){
     const first=rows.findIndex((r,j)=>columns[j][i]<r.low||columns[j][i]>r.high);
     if(first===-1)weekly++;else exits[first]++;
     if(rows.every((r,j)=>columns[j][i]>=r.lower&&columns[j][i]<=r.upper))joint++;
   }
   return {count:columns[0].length,insideEveryWeeklyRange:weekly,insideJointBand:joint,firstWeeklyExitCounts:exits};
 }
 return {version:"0.89.0",scope:"Synthetic scheduled visits only. Sizes in millimetres and time in weeks.",
   metric,history,step,seed,checkSeed,correlation,startSpread,rows,padding,fit:summarize(fit),check:summarize(check),
   checkPaths:check[0].map((_,i)=>check.map(column=>column[i]))};
}
if(typeof module!=="undefined")module.exports={wholePath};

function drawWholePath(...args){
 const report=wholePath(...args),slider=el("pathIndex"),button=el("exportPaths");
 const summary=el("pathSummary"),chart=el("pathChart"),number=el("pathNumber");
 slider.disabled=button.disabled=!report;
 slider.oninput=button.onclick=null;
 chart.replaceChildren();
 number.value="";
 if(!report){summary.textContent="No future visits to compare.";return;}
 const {rows,check,checkPaths}=report;
 const pct=n=>(100*n/check.count).toFixed(1)+"%";
 summary.innerHTML='<div class="row"><div>Weekly ranges<br><strong>'+pct(check.insideEveryWeeklyRange)+
   '</strong></div><div>Joint band<br><strong>'+pct(check.insideJointBand)+'</strong></div></div>'+
   '<p>Across all '+rows.length+' projected visits · '+check.insideEveryWeeklyRange+' versus '+check.insideJointBand+
   ' paths stayed inside. Joint widths increased by '+(200*report.padding).toFixed(1)+'%.</p>';
 function draw(){
   const index=Number(slider.value)-1,path=checkPaths[index];
   number.value=String(index+1);
   const span=Math.ceil(Math.max(...rows.map((r,j)=>Math.max(r.center-r.lower,r.upper-r.center,Math.abs(path[j]-r.center)))));
   const x=j=>rows.length===1?244:60+362*j/(rows.length-1);
   const y=(j,v)=>112-87*(v-rows[j].center)/span;
   const line=values=>values.map((v,j)=>x(j)+","+y(j,v)).join(" ");
   function band(lo,hi,color){
     if(rows.length===1)return '<rect x="178" width="132" y="'+y(0,rows[0][hi])+'" height="'+
       (y(0,rows[0][lo])-y(0,rows[0][hi]))+'" fill="'+color+'"/>';
     return '<polygon fill="'+color+'" points="'+line(rows.map(r=>r[lo]))+' '+
       line(rows.map(r=>r[hi])).split(" ").reverse().join(" ")+'"/>';
   }
   const first=(lo,hi)=>rows.find((r,j)=>path[j]<r[lo]||path[j]>r[hi])?.week??"none";
   chart.innerHTML='<p>Difference from model mean in millimetres<br>Blue · joint band &nbsp; Green · weekly ranges<br>Gold · selected path</p>'+
     '<svg viewBox="0 0 454 246" role="img" aria-label="Selected simulated path by week" fill="#eff6ee" font-size="16">'+
     band("lower","upper","#36648a")+band("low","high","#237567")+
     [span,0,-span].map(v=>'<text x="0" y="'+(118-87*v/span)+'">'+v+'</text>').join("")+
     '<path d="M46 112H440" stroke="#bed0cf" stroke-dasharray="4 5"/>'+
     '<polyline fill="none" stroke="#ffcf82" stroke-width="3" points="'+line(path)+'"/>'+
     rows.map((r,j)=>'<circle cx="'+x(j)+'" cy="'+y(j,path[j])+'" r="5" fill="#ffcf82"/><text x="'+x(j)+'" text-anchor="middle" y="227">'+r.week+'</text>').join("")+
     '</svg><p>First week outside weekly ranges · '+first("low","high")+'<br>First week outside joint band · '+first("lower","upper")+'</p>'+
     '<table><caption>Sizes in millimetres</caption><thead><tr><th>Week</th><th>Path</th><th>Joint band</th></tr></thead><tbody>'+
     rows.map((r,j)=>'<tr><td>'+r.week+'</td><td>'+path[j].toFixed(1)+'</td><td>'+r.lower.toFixed(1)+'–'+r.upper.toFixed(1)+'</td></tr>').join("")+'</tbody></table>';
 }
 slider.oninput=draw;
 draw();
 button.onclick=()=>{
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify({...report,selectedPath:Number(slider.value)})],{type:"application/json"}));
   a.download="whole-path.json";
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
}
