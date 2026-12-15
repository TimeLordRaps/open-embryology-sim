"use strict";
function mountVelocity(previous){
 const section=document.createElement("section");
 section.innerHTML=`<small>LONGITUDINAL EXPERIMENT · FICTIONAL SCANS</small>
 <h2 id="measureName"></h2>
 <div id="increments"></div>
 <p>Rates use millimetres per week. A gap outside four to six weeks shows only the fictional rate. Each estimate uses the earlier scan and the reference mean rate at the interval midpoint.</p>
 <label>Scenario spacing <select id="spacing"><option value="4">4 weeks</option><option selected value="5">5 weeks</option><option value="6">6 weeks</option></select></label>
 <label class="control">Correlation between successive rate deviations <output id="rhoValue"></output><input id="rho" type="range" min="-1" max="1" step="0.1" value="0"></label>
 <p>Zero means independent intervals. Positive values favor persistence and negative values favor reversals. This unitless assumption is hypothetical.</p>
 <p id="anchor"></p>
 <div id="comparison"></div>
 <div id="scenarioRows" aria-live="polite"></div>
 <p>2,000 synthetic paths use normally distributed rates across intervals. The range is the middle 80% of simulated sizes in millimetres. It has no demonstrated coverage for individual pregnancies.</p>
 <h3>What if the starting size is uncertain?</h3>
 <label class="control">Starting standard deviation in millimetres <output id="spreadValue"></output><input type="range" min="0" max="10" step="0.5" value="0" id="startSpread"></label>
 <p>This separate experiment adds one normally distributed offset to each path at the latest available reading. It keeps the growth draws, spacing and correlation above. Zero reproduces the original paths. The slider is hypothetical and independent of the repeat reading exercise.</p>
 <div id="spreadResult" aria-live="polite"></div>
 <button id="exportSpread">Export uncertainty experiment</button>
 <h3 id="wholePath">How often does one path stay inside at every visit?</h3>
 <p>Compare separate 80% ranges for each week with a band fitted to contain 80% of entire simulated paths. A second set of 2,000 paths checks both under the same assumptions.</p>
 <div id="pathSummary" aria-live="polite"></div>
 <label class="control">Trace a check path <output id="pathNumber"></output><input id="pathIndex" type="range" min="1" max="2000" value="1"></label>
 <div id="pathChart"></div>
 <button id="exportPaths">Export path comparison</button>
 <p>Only projected visits count. Connecting lines help follow a single draw. No measurements between visits are inferred. These are synthetic frequencies with no individual clinical calibration.</p>
 <details><summary>Source and numerical limitations</summary>
 <p><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7858163/#tbl6" target="_blank" rel="noopener">Ohuma and colleagues, table 6</a> supplies rate equations. In 27 of 207 comparisons, equation-based percentiles differed from printed values beyond rounding tolerance. Maximum difference was under 0.057 millimetres per week. Rounded normal multipliers followed by two-stage decimal rounding reproduced all 805 printed entries across five tables. This is a possible explanation. The simulation uses unrounded equations.</p>
 <p>The study did not validate this repeated simulation. Earlier missing scans stay missing. A change of spacing runs a different hypothetical schedule.</p></details>`;
 previous.after(section);
 mountRepeat(section);
 el("startSpread").oninput=drawGrowth;
 el("rho").oninput=drawGrowth;
 el("spacing").onchange=drawGrowth;
}
function drawVelocity(metric,history,seed){
 drawRepeat(metric,history,seed);
 const rows=compareScans(metric,history);
 const anchor=history.findLast(s=>s.observed!==null);
 const step=Number(el("spacing").value),rho=Number(el("rho").value);
 el("rhoValue").value=rho.toFixed(1);
 const future=scenarios(metric,history,step,seed,rho);
 const baseline=rho===0?future:scenarios(metric,history,step,seed);
 showSensitivity(baseline,future,anchor);
 drawStartingSpread(metric,history,step,seed,rho);
 drawWholePath(metric,history,step,seed,rho,Number(el("startSpread").value));
 el("measureName").textContent=metric+" over time";
 el("increments").innerHTML=rows.length?`<table><thead><tr><th>Weeks</th><th>Scan rate</th><th>Mean rate</th><th>Estimate error (millimetres)</th></tr></thead><tbody>${rows.map(r=>{
 const observed=history.find(s=>s.week===r.end).observed;
 return '<tr><td>'+r.start+'–'+r.end+'</td><td>'+r.rate.toFixed(2)+'</td><td>'+(r.reference?r.reference.mean.toFixed(2):"Outside interval")+'</td><td>'+(r.reference?Math.abs(observed-r.estimate).toFixed(2):"—")+'</td></tr>';
 }).join("")}</tbody></table>`:"Two available scans are needed for a rate.";
 el("anchor").textContent=anchor?"Starting from week "+anchor.week+" · "+anchor.observed+" millimetres"+(anchor.week!==history.at(-1).week?" · latest scan missing":""):"Awaiting a fictional measurement.";
 el("scenarioRows").innerHTML=future.length?`<table><caption>Scenario sizes in millimetres</caption><thead><tr><th>Week</th><th>Mean path</th><th>Middle 80%</th></tr></thead><tbody>${future.map(r=>'<tr><td>'+r.week+'</td><td>'+r.center.toFixed(1)+'</td><td>'+r.low.toFixed(1)+' – '+r.high.toFixed(1)+'</td></tr>').join("")}</tbody></table>`:anchor?"No further full interval through week 40.":"";
}

function showSensitivity(baseline,future,anchor){
 const panel=el("comparison");
 panel.replaceChildren();
 if(!future.length)return;
 const width=r=>r.high-r.low;
 const last=future.at(-1);
 const comparison=baseline.at(-1);
 const max=Math.max(1,...baseline.map(width),...future.map(width));
 const bars=(row,i)=>{
   const y=34+i*48;
   const bar=(r,offset,color)=>'<rect x="72" y="'+(y+offset)+'" width="'+(350*width(r)/max)+'" height="12" rx="3" fill="'+color+'"/><text x="'+(82+350*width(r)/max)+'" y="'+(y+offset+12)+'">'+width(r).toFixed(1)+'</text>';
   return '<text x="6" y="'+(y+18)+'">'+row.week+'</text>'+bar(baseline[i],0,"#70cfe6")+bar(row,17,"#ffc289");
 };
 const title="Width of middle 80% in millimetres";
 panel.innerHTML='<h3>'+title+'</h3><p>Blue · independent intervals<br>Gold · selected correlation, same random draws</p>'+
   '<svg viewBox="0 0 510 '+(40+future.length*48)+'" role="img" aria-label="'+title+'" font-size="17" fill="#eff6ee"><text x="6" y="19">Week</text>'+future.map(bars).join("")+'</svg>'+
   '<p id="delta">'+(last.week===anchor.week+Number(el("spacing").value)?"Only one interval fits. Correlation has no effect yet.":"Week "+last.week+" · width change "+(width(last)-width(comparison)).toFixed(1)+" millimetres")+'</p>';
}


