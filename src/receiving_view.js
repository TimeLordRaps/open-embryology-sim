"use strict";
function receivingTable(comparison){
 return '<h3>What if the depot checks space before sending?</h3>'+
 '<p>Compare the revised shipments above with trips limited by projected free space. Packs held back stay at the depot until a later review or expiration. Both plans have the same inventory, routes and review times.</p>'+
 '<div style="overflow:auto"><table><caption>Before → after checking receiving space</caption><thead><tr><th>Scenario</th><th>Refused packs</th><th>Unfilled requests</th><th>Gained starts</th><th>Lost starts</th><th>Longer waits</th><th>Shorter waits</th></tr></thead><tbody id="receivingRows">'+
 comparison.rows.map(r=>'<tr><td>'+r.label+'</td><td>'+r.previousRejected+' → '+r.rejected+'</td><td>'+r.previousMissing+' → '+r.missing+'</td><td>'+r.gained+'</td><td>'+r.lost+'</td><td>'+r.longer+'</td><td>'+r.shorter+'</td></tr>').join("")+
 '</tbody></table></div><div id="receivingAudit"></div>'+
 '<details><summary>How the space check works</summary><p>Use the same initial shipment targets. At departure, project occupancy just before delivery from requests already eligible and stock already committed. No same-hour service frees space for receipt. The first two trips can shrink. Subsequent reviews reconsider available stock and uncovered demand across all sites. The simulation replays each result against actual receipts and queue times. This rule can leave stock unused and does not guarantee fewer shortages.</p></details>';
}
function showReceivingAudit(comparison,i){
 const r=comparison.forecast.rows[i];
 const trips=[...r.earlyTrips,...r.decisions.flatMap(d=>d.sites.map(s=>({...s,hour:d.hour})))];
 read("receivingAudit").innerHTML='<h4>'+r.label+' · dispatch audit</h4>'+
 '<p>Through hour '+r.horizon+' · '+r.used+' packs used · '+r.expiredDepot+' expired at depot · '+r.transit+' expired in transit · '+r.expiredSites+' expired at sites · '+(r.unusedDepot+r.unusedSites)+' still usable.</p>'+
 '<div style="overflow:auto;max-height:25rem"><table><caption>Initial shipment targets and subsequent reviews, in packs</caption><thead><tr><th>Dispatch hour</th><th>Site</th><th>Eligible requests</th><th>First two trip targets</th><th>Space at arrival</th><th>Sent</th><th>Arrival hour</th></tr></thead><tbody id="receivingTrips">'+
 trips.map(s=>'<tr><td>'+s.hour+'</td><td>'+s.site+'</td><td>'+s.visible+'</td><td>'+(s.planned??"—")+'</td><td>'+s.space+'</td><td>'+s.sent+'</td><td>'+(s.sent?s.arrival:"—")+'</td></tr>').join("")+'</tbody></table></div>';
}
