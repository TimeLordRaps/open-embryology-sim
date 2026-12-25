"use strict";
// Fictional referral overhead [cost units, hours], shared once per partner.
const links={
 Harbor:{Valley:[4,3],Ridge:[6,2]},
 Valley:{Harbor:[4,3],Ridge:[5,4]},
 Ridge:{Harbor:[6,2],Valley:[5,4]}
};
function enumerateAccess(input,lookup){
 const {origin,required,deadline,budget,delay,outage}=input;
 const names=Object.keys(links);
 if(!names.includes(origin)||!(outage===null||names.includes(outage)))throw Error("Unknown site");
 if(!Number.isInteger(deadline)||deadline<1||deadline>168||
    !Number.isInteger(budget)||budget<0||budget>999||
    !Number.isInteger(delay)||delay<0||delay>168)throw Error("Check budget and delay limits.");
 const catalog=names.map(site=>({site,rows:lookup(site,deadline)}));
 if(!Array.isArray(required)||!required.length)throw Error("Select at least one service.");
 if(new Set(required).size!==required.length||required.some(name=>!catalog[0].rows.some(s=>s.name===name)))
   throw Error("Invalid service list");
 const choices=required.map(name=>catalog.flatMap(({site,rows})=>{
   const row=rows.find(s=>s.name===name);
   if(site===outage||!row||row.hours===null||row.cost===null)return [];
   if(!Number.isSafeInteger(row.cost)||row.cost<0||!Number.isSafeInteger(row.hours)||row.hours<0)
     throw Error("Invalid service record");
   const [,overhead]=site===origin?[0,0]:links[origin][site];
   return [{name,site,cost:row.cost,hours:row.hours,ready:row.hours+overhead+(site===origin?0:delay)}];
 }));
 const missing=required.filter((_,i)=>!choices[i].length);
 const plans=[];
 function visit(items,partner){
   if(items.length===choices.length){
     const fee=partner?links[origin][partner][0]:0;
     const cost=items.reduce((sum,s)=>sum+s.cost,fee);
     const ready=Math.max(...items.map(s=>s.ready));
     plans.push({items,partner,fee,cost,ready});
     return;
   }
   for(const row of choices[items.length]){
     if(row.site!==origin&&partner&&row.site!==partner)continue;
     visit([...items,row],row.site===origin?partner:row.site);
   }
 }
 visit([],null);
 plans.sort((a,b)=>a.cost-b.cost||a.ready-b.ready||Number(!!a.partner)-Number(!!b.partner));
 return {catalog,missing,plans};
}
function accessPlan(input,lookup){
 const {catalog,missing,plans}=enumerateAccess(input,lookup);
 const {origin,deadline,budget}=input;
 const onTime=plans.filter(p=>p.ready<=deadline);
 const feasible=onTime.filter(p=>p.cost<=budget);
 const fastest=plans.slice().sort((a,b)=>a.ready-b.ready||a.cost-b.cost)[0]??null;
 const local=plans.find(p=>!p.partner)??null;
 const frontier=[];
 for(const p of plans)if(!frontier.length||p.ready<frontier.at(-1).ready)frontier.push(p);
 return {catalog,links:links[origin],missing,combinations:plans.length,local,fastest,
   minimumOnTimeCost:onTime[0]?.cost??null,selected:feasible[0]??null,frontier};
}
if(typeof module!=="undefined")module.exports={accessPlan,links,enumerateAccess};


