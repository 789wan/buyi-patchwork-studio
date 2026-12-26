// Test-only SDK simulation. Never included in a release ZIP.
(function(){
 const mode=new URL(document.currentScript.src).searchParams.get('sdk')||'success';
 const data=new Map(),events=[];
 function log(message){events.push(message);const o=document.getElementById('test-feedback');if(o)o.textContent='本地模拟，非真实购买 · '+events.join(' | ')}
 document.addEventListener('DOMContentLoaded',()=>{const o=document.createElement('output');o.id='test-feedback';o.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:60;background:#fff4d8;color:#82622c;font:10px sans-serif;padding:3px;pointer-events:none';document.body.append(o);log('ready')});
 const sdk={
  async getLaunchOptions(){return {miniToolEnv:{buildVersion:9540000}}},
  async getStorageInfo(){return {keys:[...data.keys()],usedBytes:0,limitBytes:50000000}},
  async getStorage({key}){return {data:data.get(key)||''}},
  async setStorage({key,data:value}){if(mode==='save-fail')throw Error('mock save failure');data.set(key,value);if(key.startsWith('buyi.v1.work.'))log('saved')},
  async removeStorage({key}){data.delete(key)},
  async navigateToMiniTool(args){log('navigate:'+args.appId);await new Promise(r=>setTimeout(r,300));if(mode==='fail')throw {errMsg:'mock permission denied'};return {}}
 };
 if(mode==='unsupported')delete sdk.navigateToMiniTool;
 window.xhs={miniTool:sdk};
})();
