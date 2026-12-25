"use strict";
// Predict from four consecutive population templates. No target argument.
function forecastCentres(read,cutoff,horizon){
 if(!Number.isInteger(cutoff)||cutoff<26||![1,2,4].includes(horizon)||cutoff+horizon>38)
   throw RangeError("Outside atlas experiment");
 const history=[-3,-2,-1,0].map(d=>read(cutoff+d));
 const rows=[];
 for(let code=1;code<=87;code++){
   if(code>=83&&code<=85)continue;
   const points=history.map(r=>r?.[code]);
   if(points.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))
     throw Error("Missing regional centre");
   const last=points[3].slice();
   // Least-squares slope per week, anchored to the most recent observation.
   const predicted=last.map((v,k)=>v+horizon*points.reduce((s,p,i)=>s+(i-1.5)*p[k],0)/5);
   rows.push({code,last,predicted});
 }
 // One uniform expansion about the fixed grid centre across all regions (the grid from brain_grid.js).
 const centre=brainGrid().dims.map(n=>(n-1)/2);
 let numerator=0,denominator=0;
 const cross=[0,0,0],extent=[0,0,0];
 for(const {last,predicted} of rows)for(let k=0;k<3;k++){
   const radius=last[k]-centre[k];
   numerator+=radius*(predicted[k]-last[k]);
   denominator+=radius*radius;
   cross[k]+=radius*(predicted[k]-last[k]);
   extent[k]+=radius*radius;
 }
 if(!(denominator>0))throw Error("Missing spatial extent");
 for(const row of rows){
   row.factor=1+numerator/denominator;
   row.axisFactors=extent.map((v,k)=>v>0?1+cross[k]/v:null);
   row.pooled=row.last.map((v,k)=>v+(v-centre[k])*numerator/denominator);
 }
 for(const row of rows)row.directional=extent.every(v=>v>0)?
   row.last.map((v,k)=>v+(v-centre[k])*cross[k]/extent[k]):null;
 // Shrink toward shared growth when weekly residual shifts disagree.
 // Squared norm of the mean divided by mean squared norm lies in [0,1].
 for(const row of rows){
   let energy=0,signal=0;
   for(let k=0;k<3;k++){
     const common=(row.pooled[k]-row.last[k])/horizon;
     let sum=0;
     for(let i=1;i<4;i++){
       const delta=history[i][row.code][k]-history[i-1][row.code][k]-common;
       sum+=delta;
       energy+=delta*delta;
     }
     signal+=sum*sum;
   }
   row.weight=energy?Math.min(1,signal/(3*energy)):0;
   row.regional=row.pooled.map((v,k)=>v+row.weight*(row.predicted[k]-v));
 }
 // Limit only the correction vector. The future error itself is unbounded.
 const lengths=rows.map(r=>Math.hypot(...r.regional.map((v,k)=>v-r.pooled[k])));
 const ordered=lengths.slice().sort((a,b)=>a-b);
 const middle=ordered.length/2;
 const cap=(ordered[middle-1]+ordered[middle])/2;
 rows.forEach((r,i)=>{
   r.cap=cap;
   r.capped=lengths[i]>cap?r.pooled.map((v,k)=>v+(r.regional[k]-v)*cap/lengths[i]):r.regional.slice();
 });
 return rows;
}
function scoreCentres(rows,target,step){
 if(!Number.isFinite(step)||step<=0)throw Error("Invalid grid spacing");
 return rows.map(({code,last,predicted,pooled,directional,regional,capped,weight})=>{
   const q=target?.[code];
   if(!Array.isArray(q)||q.length!==3||!q.every(Number.isFinite))throw Error("Missing reference");
   const distance=p=>step*Math.hypot(...p.map((x,k)=>x-q[k]));
   return {code,weight,capped:distance(capped),regional:distance(regional),directional:directional?distance(directional):null,pooled:distance(pooled),trend:distance(predicted),unchanged:distance(last)};
 });
}
// Only use errors observable by the cutoff. Overlapping weeks and spatially
// related regions make these empirical radii, without a coverage guarantee.
function historicalRadii(read,cutoff,horizon,step,model="pooled"){
 if(!["pooled","directional","regional","capped"].includes(model))throw RangeError("Unknown model");
 if(!Number.isInteger(cutoff)||cutoff<26||![1,2,4].includes(horizon)||cutoff+horizon>38)
   throw RangeError("Outside atlas experiment");
 const errors=[];
 for(let origin=26;origin+horizon<=cutoff;origin++){
   const prior=forecastCentres(read,origin,horizon);
   for(const row of scoreCentres(prior,read(origin+horizon),step)){
     if(!Number.isFinite(row[model]))throw Error("Missing model evidence");
     errors.push(row[model]);
   }
 }
 errors.sort((a,b)=>a-b);
 const windows=errors.length/84;
 return {windows,bands:[50,80,90,95].map(percent=>({
   percent,radius:windows?errors[Math.ceil(percent*errors.length/100)-1]:null
 }))};
}
if(typeof module!=="undefined")module.exports={forecastCentres,scoreCentres,historicalRadii};
if(typeof document!=="undefined")(()=>{
 const get=id=>document.getElementById(id),start=get("trendStart"),ahead=get("trendAhead");
 const cloud=centreViewer();
 const read=w=>{
   const entry=brainCentres[w]??brainWeeks[w];
   if(!entry?.companion||entry.pin!==brainWeeks[w]?.pin)throw Error("Missing companion");
   return entry.centres;
 };
 function update(){
   const h=+ahead.value,model=get("trendModel").value;
   if(!start.options.length||+start.options[start.options.length-1].value!==38-h){
     const previous=+start.value||30;
     start.replaceChildren();
     for(let i=26;i<=38-h;i++)start.add(new Option(i,i));
     start.value=Math.min(previous,38-h);
   }
   const w=+start.value,body=get("trendRows"),summary=get("trendSummary");
   const bands=get("trendBands"),history=get("trendHistory");
   cloud(null);
   body.replaceChildren();
   bands.replaceChildren();
   history.textContent="UNKNOWN · Missing or inconsistent evidence.";
   try{
     const forecast=forecastCentres(read,w,h);
     let calibration;
     try{calibration=historicalRadii(read,w,h,brainWeeks[w].step,model)}
     catch{calibration=null}
     const target=read(w+h);
     const rows=scoreCentres(forecast,target,brainWeeks[w].step);
     if(rows.some(r=>!Number.isFinite(r[model])))calibration=null;
     cloud(forecast,target,model,brainWeeks[w].step,calibration?.bands.find(b=>b.percent===90)?.radius);
     if(calibration?.windows){
       history.textContent=calibration.windows+" earlier forecast windows · "+(84*calibration.windows)+
         " regional errors available by week "+w+". Observed coverage compares the selected forecast with week "+(w+h)+".";
       for(const {percent,radius} of calibration.bands){
         const hits=rows.filter(r=>r[model]<=radius).length;
         const tr=bands.insertRow();
         tr.insertCell().textContent=percent+"%";
         tr.insertCell().textContent=radius.toFixed(2);
         tr.insertCell().textContent=hits+" / 84";
         const bar=document.createElement("meter");
         bar.max=84;bar.value=hits;
         bar.setAttribute("aria-label",percent+" percent historical radius, observed coverage");
         tr.insertCell().append(bar," "+(100*hits/84).toFixed(1)+"%");
       }
     }else if(calibration)history.textContent="UNKNOWN · No completed forecasts at this horizon by week "+w+".";

     const mean=k=>rows.some(r=>!Number.isFinite(r[k]))?"UNKNOWN":(rows.reduce((s,r)=>s+r[k],0)/rows.length).toFixed(2);
     const worse=rows.filter(r=>r.trend>r.unchanged).length;
     summary.textContent="Weeks "+(w-3)+"–"+w+" → week "+(w+h)+" · Mean error in millimetres · Trend "+mean("trend")+" · Shared scale "+mean("pooled")+" · Separate axes "+mean("directional")+" · Regional blend "+mean("regional")+" · Capped blend "+mean("capped")+" · Unchanged "+mean("unchanged")+" · Trend worse in "+worse+" of "+rows.length+" regions.";
     if(rows.every(r=>Number.isFinite(r.directional))){
       const losses=rows.filter(r=>r.directional>r.pooled).length;
       summary.textContent+=" Separate axes worse than shared scale in "+losses+" of "+rows.length+" regions.";
     }
     summary.textContent+=" Regional blend worse than shared scale in "+rows.filter(r=>r.regional>r.pooled).length+" of "+rows.length+" regions.";
     const tail=key=>{
       const ordered=rows.map(r=>r[key]).sort((a,b)=>a-b);
       return ordered[Math.ceil(.9*ordered.length)-1].toFixed(2);
     };
     summary.textContent+=" Observed 90th percentile error in millimetres · Shared scale "+tail("pooled")+" · Regional blend "+tail("regional")+".";
     const worst=k=>Math.max(...rows.map(r=>r[k])).toFixed(2);
     summary.textContent+=" Adjustment limit "+(forecast[0].cap*brainWeeks[w].step).toFixed(2)+
       " millimetres. Largest observed errors in millimetres · Shared scale "+worst("pooled")+
       " · Regional blend "+worst("regional")+" · Capped blend "+worst("capped")+".";
     for(const r of rows.sort((a,b)=>b.trend-a.trend)){
       const tr=body.insertRow();
       for(const value of [r.code,r.trend.toFixed(2),r.pooled.toFixed(2),r.directional?.toFixed(2)??"UNKNOWN",r.regional.toFixed(2),r.capped.toFixed(2),(100*r.weight).toFixed(1)+"%",r.unchanged.toFixed(2),(r.trend-r.unchanged).toFixed(2)])tr.insertCell().textContent=value;
     }
   }catch{summary.textContent="UNKNOWN · Missing or inconsistent atlas evidence."}
 }
 start.onchange=ahead.onchange=get("trendModel").onchange=update;
 update();
})();

