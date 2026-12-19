"use strict";
// Network guard that tests/run_suite.py --offline loads into every Node test (through
// NODE_OPTIONS, so Node processes a test starts get it too). A connection to a host
// other than this computer fails with "network blocked by run_suite --offline", which
// the runner reports as SKIP.
if(process.env.SIM_OFFLINE==="1"){
 const MESSAGE="network blocked by run_suite --offline (SIM_OFFLINE=1)";
 const local=host=>host==null||["","localhost","127.0.0.1","::1","0.0.0.0"].includes(String(host));
 const blocked=()=>Object.assign(new Error(MESSAGE),{code:"ENETUNREACH"});
 const net=require("node:net"),dns=require("node:dns");
 const connect=net.Socket.prototype.connect;
 net.Socket.prototype.connect=function(...args){
  const first=Array.isArray(args[0])?args[0][0]:args[0];
  let host;
  if(first&&typeof first==="object"){if(first.path)return connect.apply(this,args);host=first.host}
  else if(typeof first==="number"||(typeof first==="string"&&/^\d+$/.test(first)))host=args[1];
  else return connect.apply(this,args); // a local socket path
  if(!local(host)){process.nextTick(()=>this.destroy(blocked()));return this}
  return connect.apply(this,args);
 };
 const lookup=dns.lookup;
 dns.lookup=function(host,...rest){
  if(local(host))return lookup.call(this,host,...rest);
  const callback=rest.find(x=>typeof x==="function");
  const error=blocked();
  if(callback)process.nextTick(callback,error);else throw error;
 };
 if(typeof globalThis.fetch==="function"){
  const fetch=globalThis.fetch;
  globalThis.fetch=function(input,...rest){
   const url=new URL(typeof input==="string"?input:input.url??String(input));
   if(!local(url.hostname.replace(/^\[|\]$/g,"")))return Promise.reject(new TypeError("fetch failed: "+MESSAGE));
   return fetch.call(this,input,...rest);
  };
 }
}
