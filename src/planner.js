"use strict";
function plan(input) {
  function check(ok, msg) { if (!ok) throw Error(msg); }
  function shape(x, names) {
    check(x && typeof x === "object" && !Array.isArray(x) &&
      Object.keys(x).sort().join("|") === names.split(" ").sort().join("|") &&
      names.split(" ").every(k => Object.hasOwn(x,k)), "Missing or unexpected fields");
  }
  shape(input,"item lots sites routes");
  const label = x => typeof x === "string" && /^[A-Za-z0-9][ A-Za-z0-9_-]{0,39}$/.test(x);
  check(label(input.item),"Invalid item");
  const {lots,sites,routes}=input;
  for (const [rows, fields] of [[lots,"name depot stock expires released"],
       [sites,"name need deadline"],[routes,"name depot site capacity hours cleared"]]) {
    check(Array.isArray(rows) && rows.length<=50,"Expected at most 50 rows per group");
    const seen=new Set();
    for(const row of rows) {
      shape(row,fields);
      for(const [key,value] of Object.entries(row)) {
        if(["name","depot","site"].includes(key)) check(label(value),"Invalid "+key);
        else if(["released","cleared"].includes(key)) check(typeof value==="boolean","Invalid "+key);
        else check(Number.isInteger(value) && value>=0 && value<=100000 && (key!=="hours" || value>0),"Invalid "+key);
      }
      check(!seen.has(row.name),"Duplicate name: "+row.name);
      seen.add(row.name);
    }
  }
  check(sites.length,"Missing sites");
  const graph=[];
  function node() { graph.push([]); return graph.length-1; }
  function edge(a,b,cap,cost=0) {
    const forward={to:b,cap,cost}, reverse={to:a,cap:0,cost:-cost};
    forward.back=reverse; reverse.back=forward;
    graph[a].push(forward); graph[b].push(reverse);
    return reverse;
  }
  const source=node(), sink=node();
  const supplies=lots.map(l=>{
    const id=node();
    return {id,l,used:edge(source,id,l.released?l.stock:0)};
  });
  const requests=new Map(sites.map(s=>{
    const id=node();
    return [s.name,{id,s,filled:edge(id,sink,s.need)}];
  }));
  const assignments=[];
  for(const r of routes) {
    const dest=requests.get(r.site);
    check(dest && lots.some(l=>l.depot===r.depot),"Unknown endpoint: "+r.name);
    if(!r.cleared || r.hours>dest.s.deadline) continue;
    const id=node();
    edge(id,dest.id,r.capacity,r.hours);
    for(const {l,id:from} of supplies) {
      if(l.depot===r.depot && l.expires>r.hours)
        assignments.push({l,r,flow:edge(from,id,l.stock)});
    }
  }
  // Shortest residual paths can undo an earlier allocation to avoid stranding stock.
  while(true) {
    const distance=graph.map(()=>Infinity), previous=[];
    distance[source]=0;
    for(let pass=1; pass<graph.length; pass++) {
      let changed=false;
      graph.forEach((edges,u)=>{
        for(const e of edges) if(e.cap && distance[u]+e.cost<distance[e.to]) {
          distance[e.to]=distance[u]+e.cost;
          previous[e.to]=e;
          changed=true;
        }
      });
      if(!changed) break;
    }
    if(!previous[sink]) break;
    let amount=Infinity;
    for(let v=sink;v!==source;v=previous[v].back.to) amount=Math.min(amount,previous[v].cap);
    for(let v=sink;v!==source;v=previous[v].back.to) {
      previous[v].cap-=amount;
      previous[v].back.cap+=amount;
    }
  }
  const allocations=assignments.filter(a=>a.flow.cap).map(({l,r,flow})=>({
    lot:l.name,route:r.name,site:r.site,hours:r.hours,packs:flow.cap
  }));
  const demand=[...requests.values()].map(({s,filled})=>({...s,filled:filled.cap,short:s.need-filled.cap}));
  return {model:"0.1.0",scope:"Synthetic exercise only",clinicalValidation:"NOT_ESTABLISHED",
    fieldValidation:"UNKNOWN",item:input.item,allocations,demand,
    inventory:supplies.map(({l,used})=>({...l,remaining:l.stock-used.cap})),
    short:demand.reduce((n,d)=>n+d.short,0),
    filled:demand.reduce((n,d)=>n+d.filled,0),
    packHours:allocations.reduce((n,a)=>n+a.packs*a.hours,0)};
}
if(typeof module!=="undefined") module.exports=plan;
