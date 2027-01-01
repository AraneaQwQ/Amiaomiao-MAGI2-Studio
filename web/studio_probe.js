import {api} from "../../scripts/api.js";
export async function probe(e,kind){
 const el=document.createElement(kind);
 return new Promise((resolve,reject)=>{
  const finish=error=>{
   clearTimeout(timer);
   const data={duration:el.duration,w:el.videoWidth,h:el.videoHeight};
   el.onloadedmetadata=el.onerror=null;el.removeAttribute("src");el.load();
   if(error)reject(Error(e.filename+" · 无法读取时长，请检查文件或转换格式"));
   else resolve(data);
  };
  const timer=setTimeout(()=>finish(true),10000);
  el.preload="metadata";el.onloadedmetadata=()=>finish(!Number.isFinite(el.duration));
  el.onerror=()=>finish(true);
  el.src=api.apiURL("/view?"+new URLSearchParams({filename:e.filename,subfolder:e.subfolder||"",type:"input"}));
 });
}
