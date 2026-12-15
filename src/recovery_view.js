"use strict";
function mountRecovery(context,report,life,caps,forecast,shock,index){
 const panel=read("recoveryPanel"),body=read("recoveryResults"),save=read("saveRecovery");
 panel.hidden=!context;body.replaceChildren();save.disabled=true;save.onclick=null;
 read("receiptLag").oninput=null;
 read("noticeControls").oninput=null;
 read("correctionControls").oninput=null;
 read("correctionResults").replaceChildren();read("receiptResults").replaceChildren();
 if(!context){publishBloodTransport(null);return;}
 function update(){
   save.disabled=true;save.onclick=null;
   read("correctionResults").replaceChildren();read("receiptResults").replaceChildren();
   const enabled=read("enableCorrection").checked;
   read("correctionFields").style.display=enabled?"grid":"none";
   try{
     const lag=read("noticeLag").valueAsNumber;
     const field=read("reportedDelay");
     field.disabled=read("exactNotice").checked;
     if(field.disabled)field.value=shock.delay;
     const estimate=field.valueAsNumber;
     const space=recoverRoute(context,forecast,caps,shock,lag,false,estimate);
     const service=recoverRoute(context,forecast,caps,shock,lag,true,estimate);
     const exact=estimate===shock.delay?service:recoverRoute(context,forecast,caps,shock,lag,true);
     const reference=exact.rows[index];
     const r=service.rows[index],other=space.rows[index];
     const first=r.history.find(h=>h.informed);
     body.innerHTML='<p id="noticeSummary">'+shock.site+' · '+r.label+' · '+(first?'Report at hour '+service.notice+'. First eligible decision at hour '+first.hour+'.':'No later decision can use a delay report in this scenario.')+'</p>'+
       '<div style="overflow:auto"><table><caption>Frozen plan → space check → space and service check</caption><thead><tr><th>Scenario</th><th>Network unfilled</th><th>Site refusals</th><th>Expired while held, service check</th></tr></thead><tbody id="recoveryRows">'+
       service.rows.map((a,i)=>'<tr><td>'+a.label+'</td><td>'+a.previousMissing+' → '+space.rows[i].networkMissing+' → '+a.networkMissing+'</td><td>'+a.previousRejected+' → '+space.rows[i].actual.rejected+' → '+a.actual.rejected+'</td><td>'+a.expiredHeld+'</td></tr>').join("")+'</tbody></table></div>'+
       '<p>Service check compared with the frozen plan · '+r.gained+' gained starts · '+r.lost+' lost starts · '+r.longer+' longer waits · '+r.shorter+' shorter waits.</p>'+
       '<div style="overflow:auto"><table><caption>'+shock.site+' decisions in packs · '+r.label+'</caption><thead><tr><th>Hour</th><th>Report usable</th><th>Visible requests</th><th>Planned</th><th>Space check sent</th><th>Service check sent</th><th>Held after service check</th></tr></thead><tbody id="recoveryHistory">'+
       r.history.map((h,j)=>'<tr><td>'+h.hour+'</td><td>'+(h.informed?"Yes":"No")+'</td><td>'+h.visible+'</td><td>'+h.planned+'</td><td>'+other.history[j].sent+'</td><td>'+h.sent+'</td><td>'+h.held+'</td></tr>').join("")+'</tbody></table></div>';
     const affected=shock.rows[index];
     const timing=affected.affected?'Reported arrival hour '+(affected.plannedArrival+estimate)+' · actual arrival hour '+affected.actualArrival+'.':'No shipment for this site and hour.';
     body.insertAdjacentHTML("beforeend",'<h3>How much does the estimate matter?</h3><p id="reportTiming">'+timing+'</p>'+
       '<div style="overflow:auto"><table><caption>Service check · exact report → selected report</caption><thead><tr><th>Scenario</th><th>Network unfilled</th><th>Site refusals</th><th>Departures with changed quantities</th></tr></thead><tbody id="estimateRows">'+
       service.rows.map((v,i)=>{
         const e=exact.rows[i];
         const changed=v.history.filter((h,j)=>h.sent!==e.history[j].sent).map(h=>h.hour);
         return '<tr><td>'+v.label+'</td><td>'+e.networkMissing+' → '+v.networkMissing+'</td><td>'+e.actual.rejected+' → '+v.actual.rejected+'</td><td>'+(changed.length?'Hour '+changed.join(', '):'None')+'</td></tr>';
       }).join("")+'</tbody></table></div><p>At '+shock.site+', '+reference.actual.starts.length+' requests started with the exact report and '+r.actual.starts.length+' with the selected report. Delayed starts are included.</p>');
     const correction=enabled?correctionReplay(context,forecast,caps,shock,service,index,{
       after:read("correctionLag").valueAsNumber,estimate:read("correctionEstimate").valueAsNumber
     }):null;
     if(correction)showCorrection(service,correction,index);
     const baseline=correction?.revised??service;
     const confirmed=recoverRoute(context,forecast,caps,shock,lag,true,estimate,
       baseline.followUp??null,read("receiptLag").valueAsNumber);
     showReceipt(baseline,confirmed,index);
     publishBloodTransport({report,caps,forecast,shock,service,revised:baseline,confirmed});
     save.onclick=()=>{
       const record={version:"0.34.0",scope:"Fictional delay notification",context,options:report.options,
        percent:report.percent,lag:report.lag,life,caps,scenario:r.label,shock,space,service,exact,correction,confirmed};
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       link.download="delay-response.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
     save.disabled=false;
   }catch(error){publishBloodTransport(null);body.textContent=error.message;}
 }
 read("receiptLag").oninput=update;read("correctionControls").oninput=update;read("noticeControls").oninput=update;update();
}
function showCorrection(service,comparison,index){
 const {revised,windows}=comparison,original=service.rows[index],row=revised.rows[index];
 const first=row.history.find(h=>h.updated);
 read("correctionResults").innerHTML='<h3>When does the follow-up change a shipment?</h3>'+
 '<p id="correctionStatus">'+row.label+' · First report at hour '+service.notice+' · follow-up at hour '+revised.updateHour+'. '+
 (first?'First eligible decision at hour '+first.hour+'.':'No later decision can use this update.')+'</p>'+
 '<p id="correctionImpact">Network unfilled with the service check · '+original.networkMissing+' → '+row.networkMissing+'. The physical trip stays unchanged.</p>'+
 '<div style="overflow:auto"><table><caption>Timing sensitivity for the same revised estimate</caption><thead><tr><th>Hours after first report</th><th>First eligible hour</th><th>Network unfilled</th><th>Site refusals</th></tr></thead><tbody id="correctionWindows">'+
 windows.map(w=>'<tr><td>'+w.start+'–'+w.end+(w.start<=revised.followUp.after&&revised.followUp.after<=w.end?' · selected':'')+'</td><td>'+(w.firstUse??"—")+'</td><td>'+w.missing+'</td><td>'+w.refused+'</td></tr>').join("")+
 '</tbody></table></div><details><summary>Compare decisions before and after the update</summary><div style="overflow:auto"><table><caption>Service check · packs sent</caption><thead><tr><th>Hour</th><th>Estimate in hours</th><th>Single report</th><th>With follow-up</th><th>Held after update policy</th></tr></thead><tbody id="correctionHistory">'+
 row.history.map((h,j)=>'<tr><td>'+h.hour+'</td><td>'+(h.estimate??"—")+'</td><td>'+original.history[j].sent+'</td><td>'+h.sent+'</td><td>'+h.held+'</td></tr>').join("")+
 '</tbody></table></div></details><p>The revised estimate replaces the first estimate at the start of its report hour. Zero cancels the delay response and releases usable held packs at the next eligible decision. No earlier departure can change. The single-report results below stay available for comparison.</p>';
}
function showReceipt(baseline,confirmed,index){
 const row=confirmed.rows[index],r=row.receipt;
 const first=row.history.find(h=>h.confirmed);
 const status=r?'Arrival at hour '+r.arrival+' · confirmation at hour '+r.confirmHour+
   (first?' · first usable at hour '+first.hour+'.':' · no remaining dispatch review.')+
   ' Retrospective tally of '+r.total+' packs · '+r.accepted+' accepted · '+r.refused+' refused · '+r.expired+' expired in transit.':
   'No shipment to confirm in this scenario.';
 read("receiptResults").innerHTML='<p id="receiptStatus">'+status+'</p>'+
   '<p>Confirmation replaces all estimates from that hour onward. Only arrival timing enters the decision. An on-time receipt restores scheduled dispatches. Earlier shipments stay fixed.</p>'+
   '<div style="overflow:auto"><table><caption>'+(baseline.followUp?'Two reports':'Single report')+' → with confirmation</caption><thead><tr><th>Scenario</th><th>Network unfilled</th><th>Site refusals</th></tr></thead><tbody id="receiptRows">'+
   confirmed.rows.map((a,i)=>'<tr><td>'+a.label+'</td><td>'+baseline.rows[i].networkMissing+' → '+a.networkMissing+'</td><td>'+baseline.rows[i].actual.rejected+' → '+a.actual.rejected+'</td></tr>').join("")+
   '</tbody></table></div><div style="overflow:auto"><table><caption>'+row.label+' · dispatch review</caption><thead><tr><th>Hour</th><th>Source</th><th>Extra travel hours</th><th>Packs sent before → after confirmation policy</th></tr></thead><tbody id="receiptHistory">'+
   row.history.map((h,i)=>'<tr><td>'+h.hour+'</td><td>'+(h.confirmed?'Receipt':h.updated?'Follow-up':h.estimate===null?'Schedule':'First report')+'</td><td>'+(h.estimate??'—')+'</td><td>'+baseline.rows[index].history[i].sent+' → '+h.sent+'</td></tr>').join("")+'</tbody></table></div>';
}
