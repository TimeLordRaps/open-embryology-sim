"use strict";
function reviewPanel(review,timeline){
 const trends=trendReview(review,timeline);
 const cell=n=>n===undefined?"—":n.toFixed(2);
 const scored=review.checks.filter(r=>r.status==="Scored");
 const lines=review.checks.map(r=>`<tr><td>${r.week}</td>
 <td>${r.from??"—"}${r.grid?" · "+r.grid+" · "+r.step+" weeks":""}</td>
 <td>${cell(r.mean)}</td><td>${cell(r.observed)}</td>
 <td>${r.error===undefined?r.status:(r.error>0?"+":"")+cell(r.error)}</td></tr>`).join("");
 const chart=scored.length?errorPlot(scored):"<p>Waiting for a later released measurement at a projected week.</p>";
 const archive=review.issued.map(a=>`<details><summary>Week ${a.week} scan · released ${dateLabel(a.released)}</summary>
 <table><caption>Reconstructed at release · millimetres</caption>
 <thead><tr><th>Spacing</th><th>Week</th><th>Mean</th><th>Middle 80%</th></tr></thead><tbody>
 ${a.grids.map(g=>g.points.map(p=>'<tr><td>'+g.step+' weeks · '+(g.step===a.primary?'Main':'Alternate')+'</td><td>'+p.week+'</td><td>'+cell(p.center)+'</td><td>'+cell(p.low)+' – '+cell(p.high)+'</td></tr>').join("")).join("")}
 </tbody></table></details>`).join("");
 return `<section id="reviewPanel"><small>FICTIONAL SCAN REPLAY · ${review.metric}</small>
 <h2>How did earlier projections compare?</h2>
 <p>Differences are the released reading minus the projected mean, in millimetres. Positive values mean the reading was larger.</p>
 ${chart}
 <table><caption>Each visit uses only earlier reports available before that visit began.</caption>
 <thead><tr><th>Visit week</th><th>Source week and spacing</th><th>Mean</th><th>Reading</th><th>Difference or status</th></tr></thead><tbody id="reviewRows">${lines}</tbody></table>
 <h3>Did the simulation beat a straight line?</h3>
 <p>Extend the change per week between the two most recent scans available at issue. Lead time runs from report release to the target visit. Errors are absolute, in millimetres. Positive gains mean less error for the simulation.</p>
 <div id="trendReview">${trends.map(t=>'<article><b>Week '+t.week+' · '+t.leadHours+' hours ahead</b><p>'+
 (t.trend===undefined?t.status:'Scans at weeks '+t.from+' and '+t.to+' · straight line '+cell(t.trend)+' millimetres<br>'+
 (t.status==="Scored"?'Straight-line error '+cell(t.trendError)+' · simulation error '+cell(t.modelError)+' · gain '+cell(t.gain):t.status))+'</p></article>').join("")||"No matching projection yet."}</div>
 <h3>Projections by release</h3><div id="archive">${archive||"No released scan with a measurement."}</div>
 <p>These are reconstructions from current settings. All three spacings use the same starting measurement. The main spacing is preferred when it lands on the visit week, then four, five and six weeks in that order. No interpolation or selection by observed error. This exercise does not measure clinical accuracy.</p></section>`;
}
function errorPlot(rows){
 const radius=Math.max(1,...rows.flatMap(r=>[Math.abs(r.error),r.mean-r.low,r.high-r.mean]));
 const scale=Math.ceil(radius);
 const x=d=>315+205*d/scale;
 const bottom=rows.length*48+18;
 return '<p>Blue spans the middle 80% of simulated sizes relative to the mean. Gold marks the fictional reading. The white line is zero difference.</p>'+
 '<svg style="max-width:740px" role="img" aria-label="Differences from the projected mean in millimetres" viewBox="0 0 560 '+(bottom+39)+'" fill="#bed0cf">'+
 rows.map((r,i)=>{
   const y=32+i*48;
   return '<text x="4" y="'+(y+6)+'">Week '+r.week+'</text><rect x="'+x(r.low-r.mean)+'" y="'+(y-8)+'" width="'+(x(r.high-r.mean)-x(r.low-r.mean))+'" height="16" rx="5" fill="#4d9bb1"/>';
 }).join("")+
 '<path stroke="white" d="M315 8V'+bottom+'"/>'+
 rows.map((r,i)=>'<circle cx="'+x(r.error)+'" cy="'+(32+i*48)+'" r="7" fill="#ffc289" stroke="#132f32"/>').join("")+
 [-scale,0,scale].map(n=>'<text text-anchor="middle" x="'+x(n)+'" y="'+(bottom+21)+'">'+n+'</text>').join("")+'</svg>';
}
