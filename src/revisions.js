"use strict";
// Only adjacent issued reports. Do not bridge a missing grid with another spacing.
function matchedRevisions(review,now){
 const pairs=[];
 const released=review.issued.filter(a=>a.released<=now);
 for(let i=1;i<released.length;i++){
  const before=released[i-1],after=released[i];
  if(before.released>=after.released)continue;
  for(const grid of after.grids){
   const earlier=before.grids.find(g=>g.step===grid.step);
   for(const point of grid.points){
    const prior=earlier?.points.find(p=>p.week===point.week);
    if(!prior||point.week*168<=after.released)continue;
    const width=p=>p.high-p.low;
    pairs.push({from:before.week,to:after.week,release:after.released,step:grid.step,
      week:point.week,prior,point,shift:point.center-prior.center,
      widthChange:width(point)-width(prior),future:point.week*168>now});
   }
  }
 }
 return pairs;
}
function revisionPanel(record){
 const pairs=matchedRevisions(record.review,record.absoluteHour);
 const fixed=n=>n.toFixed(2);
 const delta=n=>(n>0?"+":"")+fixed(n);
 const cards=pairs.map(r=>{
   const min=Math.floor(Math.min(r.prior.low,r.point.low))-1;
   const max=Math.ceil(Math.max(r.prior.high,r.point.high))+1;
   const x=n=>66+274*(n-min)/(max-min);
   function band(p,y,week,color){
     return '<text x="0" y="'+(y+4)+'">Week '+week+'</text><rect x="'+x(p.low)+'" y="'+(y-6)+'" width="'+(x(p.high)-x(p.low))+'" height="12" rx="4" fill="'+color+'"/><path d="M'+x(p.center)+' '+(y-10)+'v20" stroke="white" stroke-width="3"/>';
   }
   const summary=p=>fixed(p.center)+' · width '+fixed(p.high-p.low);
   return '<article style="border-top:1px solid #456468;padding:14px 0"><b>Target week '+r.week+' · '+r.step+'-week spacing</b>'+
   '<p>Updated '+dateLabel(r.release)+' · '+(r.future?'Future target':'Historical target')+'</p>'+
   '<svg aria-hidden="true" viewBox="0 0 360 88" style="max-width:510px;font-size:13px" fill="#bed0cf">'+
   band(r.prior,16,r.from,"#508fa4")+band(r.point,45,r.to,"#38aa8c")+
   '<text x="66" y="78">'+min+'</text><text x="340" y="78" text-anchor="end">'+max+'</text></svg>'+
   '<div>Week '+r.from+' mean '+summary(r.prior)+'<br>Week '+r.to+' mean '+summary(r.point)+'</div>'+
   '<p style="color:#9debc8">Mean change '+delta(r.shift)+' · Width change '+delta(r.widthChange)+'</p></article>';
 }).join("");
 return '<section id="matchedRevisions"><small>FICTIONAL ULTRASOUND · '+record.review.metric+'</small><h2>What changed with the next report?</h2>'+
 (cards?'<p>Each pair shares a target week, spacing and scale in millimetres. Bars show the middle 80% of 2,000 simulated paths. White marks show the model means. Changes use unrounded values.</p>'+cards+
 '<p>Each update starts from the latest released scan and simulates fewer remaining intervals. A narrower range alone says nothing about accuracy. The model treats the starting reading as exact.</p>':
 '<p>No matching pair yet. Two consecutive projections must reach the same future week with identical spacing before that week begins.</p>')+'</section>';
}
if(typeof module!=="undefined")module.exports={matchedRevisions};
