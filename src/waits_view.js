"use strict";
function mountWaits(body,trials){
 if(!trials)return;
 body.insertAdjacentHTML("beforeend",'<div id="waitComparison"><h3>Who waits longer?</h3>'+
 '<p>Hours from eligibility at the blood count site until service starts. A request without a pack has no start time. A dash means the wait is unknown.</p>'+
 '<div class="controls"><label>Demand scenario<select id="waitTrial">'+trials.map((t,i)=>'<option value="'+i+'">'+t.label+'</option>').join("")+'</select></label>'+
 '<label>Show requests<select id="waitFilter"><option value="worse">Longer or lost start</option><option value="better">Shorter or gained start</option><option value="all">All requests</option></select></label></div>'+
 '<div id="waitResults" aria-live="polite"></div></div>');
 const labels={longer:"Longer",shorter:"Shorter",lost:"Lost start",gained:"Gained start",unchanged:"Same wait",stillUnfilled:"Still unfilled"};
 function show(){
   const t=trials[Number(read("waitTrial").value)],c=t.counts;
   const filter=read("waitFilter").value;
   const matches=t.rows.filter(r=>filter==="all"||(filter==="worse"?["longer","lost"]:["shorter","gained"]).includes(r.change));
   const deltas=t.rows.filter(r=>r.change==="longer").map(r=>r.afterWait-r.beforeWait);
   const summary='<p id="waitSummary">'+c.longer+' longer · '+c.lost+' lost starts · '+c.shorter+' shorter · '+c.gained+' gained starts · '+c.unchanged+' same wait · '+c.stillUnfilled+' still unfilled</p>'+
     (deltas.length?'<p>Largest increase among requests filled in both plans · '+Math.max(...deltas)+' hours.</p>':"");
   read("waitResults").innerHTML=summary+(matches.length?
     '<div style="overflow:auto;max-height:25rem"><table><caption>Matching requests · '+matches.length+' of '+t.rows.length+'</caption><thead><tr><th>Site</th><th>Request</th><th>Eligible hour</th><th>Current wait</th><th>New wait</th><th>Change</th></tr></thead><tbody id="waitRows">'+
     matches.map(r=>'<tr><td>'+r.site+'</td><td>'+(r.caseNumber===undefined?'Burst '+r.burstNumber:'Case '+r.caseNumber)+'</td><td>'+r.eligible+'</td><td>'+(r.beforeWait??"—")+'</td><td>'+(r.afterWait??"—")+'</td><td>'+labels[r.change]+'</td></tr>').join("")+'</tbody></table></div>':
     '<p>No matching requests in this scenario.</p>');
 }
 read("waitTrial").onchange=show;
 read("waitFilter").onchange=show;
 show();
}
