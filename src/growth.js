"use strict";
// Independent invented measurements in millimetres. Never derive these from the index.
const sampleScans={
 Aster:{20:[170,149,30],30:[281,258,55]},
 Clover:{18:[149,125,26],24:[217,196,43],32:[295,284,61]}
};
const measurements=["Head Circumference","Abdominal Circumference","Femur Length"];
function scanReading(name,week,metric){
 const column=measurements.indexOf(metric);
 if(column<0)throw Error("Unknown measurement");
 return sampleScans[name]?.[week]?.[column]??null;
}
if(typeof module!=="undefined")module.exports={measurements,scanReading};
function drawGrowth(){
 const metric=el("metric").selectedIndex;
 const title=measurements[metric];
 const {rows,source,citation}=growthReference[title];
 const current=person(),i=el("visit").selectedIndex;
 const now=current.visits[i][0];
 const known=current.visits.slice(0,i+1).map(([week,index])=>{
   const observed=index===null?null:scanReading(current.name,week,title);
   return {week,observed};
 });
 drawVelocity(title,known,current.seed);

 const scans=known.filter(s=>s.observed!==null).map(({week})=>({week,sizes:measurements.map(m=>scanReading(current.name,week,m))}));
 drawJointGrowth(scans.at(-1)??null,now,current.seed,scans);
 const focus=Number(el("week").value);
 const selected=rows.find(row=>row[0]===focus);
 const x=w=>48+(w-12)*17.5;
 const max=metric===2?80:400;
 const y=v=>234-210*v/max;
 const coords=k=>rows.map(row=>x(row[0])+","+y(row[k]));
 const line=w=>'<path stroke="#cdd" stroke-dasharray="3 5" d="M'+x(w)+' 16v218"/>';
 const chart='<svg viewBox="0 0 564 280" role="img" aria-label="'+title+' in millimetres by exact gestational week">'+
 [0,1,2,3,4].map(n=>'<path stroke="#365359" d="M48 '+y(max*n/4)+'h490"/><text fill="#bed0cf" x="4" y="'+(y(max*n/4)+4)+'">'+max*n/4+'</text>').join("")+
 [12,16,20,24,28,32,36,40].map(w=>'<text text-anchor="middle" fill="#bed0cf" x="'+x(w)+'" y="259">'+w+'</text>').join("")+
 '<polygon fill="#70cfe6" opacity=".22" points="'+coords(1).concat(coords(3).reverse()).join(" ")+'"/>'+
 '<polyline fill="none" stroke="#70cfe6" stroke-width="3" points="'+coords(2).join(" ")+'"/>'+line(now)+
 (selected?'<circle fill="#70cfe6" stroke="#122e32" r="5" cx="'+x(focus)+'" cy="'+y(selected[2])+'"/>':"")+
 known.filter(s=>s.observed!==null).map(s=>'<circle fill="#ffc289" stroke="#102629" cx="'+x(s.week)+'" cy="'+y(s.observed)+'" r="5"/>').join("")+'</svg>';
 el("refChart").innerHTML=chart;
 el("focusLabel").textContent=focus;
 el("values").textContent=selected?"10th percentile "+selected[1].toFixed(1)+" · Median "+selected[2].toFixed(1)+" · 90th percentile "+selected[3].toFixed(1)+" millimetres":"Outside the equations' range of 14–40 weeks. No reference value.";
 el("scans").innerHTML=known.map(({week,observed})=>{
   const row=rows.find(r=>r[0]===week);
   return '<tr><td>'+week+'</td><td>'+(observed??"Missing")+'</td><td>'+(row?row[2].toFixed(1):"Unavailable")+'</td><td>'+(row&&observed!==null?(observed-row[2]).toFixed(1):"—")+'</td></tr>';
 }).join("");
 el("referenceLink").href=source;
 el("referenceLink").textContent=title+" · "+citation;
}
function syncGrowth(){
 el("week").value=person().visits[el("visit").selectedIndex][0];
 drawGrowth();
}
function mountGrowth(){
 const panel=document.createElement("section");
 panel.id="growth";
 panel.innerHTML=`<small>POPULATION REFERENCE · MILLIMETRES</small>
 <h2>Fetal growth by week</h2>
 <label>Measurement <select id="metric">${measurements.map(m=>'<option>'+m+'</option>').join("")}</select></label>
 <div id="refChart"></div>
 <p>Blue shows the median and 10th to 90th percentiles computed from the published INTERGROWTH-21st equations. Gold dots are fictional scans. The dotted line marks the current visit. The reference describes a population and cannot predict this baby’s growth.</p>
 <label class="control">Explore reference week <output id="focusLabel"></output><input id="week" type="range" min="12" max="40" step="1"></label>
 <p id="values" aria-live="polite"></p>
 <table><caption>Encounters so far · millimetres</caption><thead><tr><th>Week</th><th>Fictional scan</th><th>Median</th><th>Difference</th></tr></thead><tbody id="scans"></tbody></table>
 <p>Difference equals fictional reading minus reference median. Missing values stay missing.</p>
 <a id="referenceLink" target="_blank" rel="noopener"></a><br><small>Computed from the INTERGROWTH-21st fitted equations (Papageorghiou et al., Lancet 2014, Table 2). No published centile table is reproduced.</small>`;
 document.querySelector("main .stack").prepend(panel);
 mountVelocity(panel);
 mountJointGrowth();
 el("week").oninput=drawGrowth;
 el("metric").onchange=drawGrowth;
 syncGrowth();
}


