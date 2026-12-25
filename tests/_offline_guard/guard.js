"use strict";
// Network guards that tests/run_suite.py loads into every Node test (through NODE_OPTIONS,
// so Node processes a test starts get them too). Two switches, either or both:
// SIM_OFFLINE=1 (--offline): a connection to a host other than this computer fails with
// "network blocked by run_suite --offline". SIM_NO_ATLAS=1 (every GitHub Actions job): a
// connection to the de Bakker atlas site (3dembryo.nl and every name under it) fails with
// "atlas download blocked (SIM_NO_ATLAS=1)". The runner reports either as SKIP.
// sitecustomize.py beside this file does the same for Python.
const OFFLINE=process.env.SIM_OFFLINE==="1",NO_ATLAS=process.env.SIM_NO_ATLAS==="1";
if(OFFLINE||NO_ATLAS){
 const OFFLINE_MESSAGE="network blocked by run_suite --offline (SIM_OFFLINE=1)";
 const ATLAS_MESSAGE="atlas download blocked (SIM_NO_ATLAS=1): the de Bakker atlas is not read on this machine";
 const local=host=>host==null||["","localhost","127.0.0.1","::1","0.0.0.0"].includes(String(host));
 const atlas=host=>{const name=String(host??"").trim().replace(/\.$/,"").toLowerCase();return name==="3dembryo.nl"||name.endsWith(".3dembryo.nl")};
 const refusal=host=>NO_ATLAS&&host!=null&&atlas(host)?ATLAS_MESSAGE:OFFLINE&&!local(host)?OFFLINE_MESSAGE:null;
 const blocked=message=>Object.assign(new Error(message),{code:"ENETUNREACH"});
 const net=require("node:net"),dns=require("node:dns");
 const connect=net.Socket.prototype.connect;
 net.Socket.prototype.connect=function(...args){
  const first=Array.isArray(args[0])?args[0][0]:args[0];
  let host;
  if(first&&typeof first==="object"){if(first.path)return connect.apply(this,args);host=first.host}
  else if(typeof first==="number"||(typeof first==="string"&&/^\d+$/.test(first)))host=args[1];
  else return connect.apply(this,args); // a local socket path
  const message=refusal(host);
  if(message){process.nextTick(()=>this.destroy(blocked(message)));return this}
  return connect.apply(this,args);
 };
 const lookup=dns.lookup;
 dns.lookup=function(host,...rest){
  const message=refusal(host);
  if(!message)return lookup.call(this,host,...rest);
  const callback=rest.find(x=>typeof x==="function");
  const error=blocked(message);
  if(callback)process.nextTick(callback,error);else throw error;
 };
 if(typeof globalThis.fetch==="function"){
  const fetch=globalThis.fetch;
  globalThis.fetch=function(input,...rest){
   const url=new URL(typeof input==="string"?input:input.url??String(input));
   const message=refusal(url.hostname.replace(/^\[|\]$/g,""));
   if(message)return Promise.reject(new TypeError("fetch failed: "+message));
   return fetch.call(this,input,...rest);
  };
 }
}
