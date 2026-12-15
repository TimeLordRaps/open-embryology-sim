"use strict";
function mountTransport(context,report,life,storage,receiving){
 const panel=read("transportPanel"),body=read("transportResults"),save=read("saveTransport");
 mountRecovery();
 panel.hidden=!context;save.disabled=true;save.onclick=null;body.replaceChildren();
 read("transportControls").oninput=null;
 if(!context)return;
 const {forecast}=receiving;
 const hours=[...new Set([context.settings.dispatch,...forecast.rows.flatMap(r=>r.earlyTrips.map(t=>t.hour)),
   ...forecast.rows[0].decisions.map(d=>d.hour)])].sort((a,b)=>a-b);
 read("tripHour").innerHTML=hours.map(h=>'<option value="'+h+'">Hour '+h+'</option>').join("");
 read("tripScenario").innerHTML=forecast.rows.map((r,i)=>'<option value="'+i+'">'+r.label+'</option>').join("");
 function update(){
   mountRecovery();
   save.disabled=true;save.onclick=null;
   try{
     const shock=travelShock(context,forecast,storage.caps,read("tripSite").value,Number(read("tripHour").value),read("tripDelay").valueAsNumber);
     const r=shock.rows[Number(read("tripScenario").value)],a=r.actual;
     const x=h=>42+h*9;
     const max=Math.max(1,...r.sweep.map(v=>v.networkMissing)),y=n=>155-n*130/max;
     const points=r.sweep.map(s=>x(s.hours)+","+y(s.networkMissing)).join(" ");
     const summary=r.affected?r.affected+' packs · planned arrival hour '+r.plannedArrival+' · actual hour '+r.actualArrival+
       (r.overtakenBy.length?'. Overtaken by departures at hour '+r.overtakenBy.join(", ")+'.':'. No later trip arrives first.'):"No packs departed for this site at this hour in the selected scenario.";
     body.innerHTML='<p id="tripSummary">'+summary+'</p>'+
       '<p id="tripChange">Network requests unfilled · '+r.sweep[0].networkMissing+' → '+a.networkMissing+'. At '+shock.site+' · '+a.longer+' longer waits · '+a.shorter+' shorter waits · '+a.lost+' lost starts · '+a.gained+' gained starts.</p>'+
       '<svg viewBox="0 0 500 202" style="width:100%;max-width:750px" role="img" aria-label="Network requests unfilled at each additional delay from zero to 48 hours">'+
       '<path d="M42 25V155H474" fill="none" stroke="#719598"/><polyline points="'+points+'" fill="none" stroke="#70ddb9" stroke-width="3"/>'+
       '<circle cx="'+x(shock.delay)+'" cy="'+y(a.networkMissing)+'" r="5" fill="#ffc289"/><g fill="#cde5df" font-size="13"><text x="6" y="29">'+max+'</text><text x="25" y="158">0</text>'+
       [0,8,16,24,32,40,48].map(h=>'<text text-anchor="middle" x="'+x(h)+'" y="174">'+h+'</text>').join("")+
       '<text x="256" y="196" text-anchor="middle">Additional travel hours</text></g></svg>'+
       '<p>At '+shock.site+' through hour '+r.horizon+' · '+a.transit+' expired in transit · '+a.expired+' expired on site · '+a.rejected+' refused · '+a.unused+' still usable.</p>'+
       '<div style="overflow:auto"><table><caption>Network requests unfilled · planned → disrupted</caption><thead><tr><th>Scenario</th><th>Packs delayed</th><th>Unfilled</th><th>Lost starts</th><th>Gained starts</th></tr></thead><tbody id="shockRows">'+
       shock.rows.map(v=>'<tr><td>'+v.label+'</td><td>'+v.affected+'</td><td>'+v.sweep[0].networkMissing+' → '+v.actual.networkMissing+'</td><td>'+v.actual.lost+'</td><td>'+v.actual.gained+'</td></tr>').join("")+'</tbody></table></div>';
     body.insertAdjacentHTML("beforeend",'<details><summary>Inspect arrivals at '+shock.site+'</summary><div style="overflow:auto"><table><caption>Usable packs offered, including opening stock</caption><thead><tr><th>Hour</th><th>Already stored</th><th>Offered</th><th>Refused</th><th>Stored before service</th></tr></thead><tbody id="shockReceipts">'+
       a.receipts.map(v=>'<tr><td>'+v.hour+'</td><td>'+v.before+'</td><td>'+v.offered+'</td><td>'+v.overflow+'</td><td>'+v.level+'</td></tr>').join("")+'</tbody></table></div></details>');
     save.onclick=()=>{
       const record={version:"0.30.0",scope:"Fictional transit disruption",context,options:report.options,
        percent:report.percent,lag:report.lag,life,caps:storage.caps,scenario:r.label,shock};
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       link.download="transport-replay.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
     mountRecovery(context,report,life,storage.caps,forecast,shock,Number(read('tripScenario').value));
     save.disabled=false;
   }catch(error){body.textContent=error.message;}
 }
 read("transportControls").oninput=update;update();
}
