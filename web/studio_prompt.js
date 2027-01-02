import {app} from "../../scripts/app.js";
import {api} from "../../scripts/api.js";
import {PromptPanel} from "./refs/prompt_panel.js";
import {collect} from "./refs/magi_state.js";
import {addPanel} from "./long_video/dom_panel.js";

const widget=(n,key)=>n?.widgets?.find(w=>w.name===key);
function source(n){
 if(!n.graph)return null;
 const hub=n.getInputNode(0);
 if(!hub||hub!==n.getInputNode(1)||hub.type!=="AmiaomiaoStudioMedia")return null;
 const d=JSON.parse(widget(hub,"project").value||"{}");
 const text=widget(hub,"text_only")?.value;
 const mode=text?"文生视频":d.mode==="first"?"单图作为首帧":"单图作为参考";
 const proxy={type:"AmiaomiaoMAGI2UnifiedMedia",widgets:hub.widgets,id:hub.id};
 const s=collect({inputs:[{name:"references"}],getInputNode:()=>proxy});
 if(text)s.doc=[];
 const counts={image:0,video:0,audio:0};
 for(const item of s.doc){
  const k=item.kind;
  item.display=d.mode==="first"?"首帧":(k==="image"?"figure":k)+"_"+(++counts[k]);
 }
 const encoder=n.getOutputNodes?.(0)?.[0];
 const consumers=encoder?.getOutputNodes?.(0)||[];
 const sampler=consumers.find(x=>["MAGI2Sampler","AmiaomiaoStudioSampler"].includes(x?.type));
 const latent=sampler?.getInputNode(sampler.inputs.findIndex(i=>i.name==="latent_image"))||n.graph._nodes.find(x=>x.properties?.studioRole==="latent");
 return {...s,mode,title:text?mode:d.mode==="first"?"首帧生成":"全能参考",seconds:widget(latent,"seconds")?.value};
}
// Server offsets count Unicode code points. Native highlights use DOM UTF-16 offsets.
function paintReferences(panel,marks){
 if(!Array.isArray(marks))return;
 const chars=Array.from(panel.input.value),parts=[];
 let cursor=0;
 for(const [start,end,kind] of marks){
  if(start>cursor)parts.push(document.createTextNode(chars.slice(cursor,start).join("")));
  const mark=document.createElement("mark");
  mark.className="is-"+kind;
  mark.textContent=chars.slice(start,end).join("");
  parts.push(mark);cursor=end;
 }
 parts.push(document.createTextNode(chars.slice(cursor).join("")+"\n"));
 panel.backdrop.replaceChildren(...parts);
 panel.markFields();panel.paintNativeHighlights();panel.syncMetrics();
}
function mount(n){
 const w=widget(n,"prompt");
 let timer,seq=0,last="",active=true,controller;
 const panel=new PromptPanel({value:w.value||"",source:()=>source(n),url:p=>api.apiURL(p),
  onChange:value=>{w.value=value;w.callback?.(value);n.graph?.change();n.setDirtyCanvas(true,true)}});
 w.hidden=true;w.options={...w.options,hidden:true};w.computeSize=()=>[0,-4];
 if(w.inputEl)w.inputEl.style.display="none";
 const {signal}=addPanel(n,"studio_editor",panel.root,410);
 panel.live.previousElementSibling.textContent="提交预览 · 文本编码输入";
 panel.live.style.maxHeight="180px";
 const status=document.createElement("span");
 status.style.cssText="display:block;white-space:normal;overflow-wrap:anywhere;color:#efbd75;max-height:48px;overflow:auto;font-size:12px";
 panel.live.parentElement.before(status);
 const normal=panel.paint.bind(panel);
 panel.paint=()=>{
  normal();
  const id=++seq;
  clearTimeout(timer);controller?.abort();
  panel.live.textContent="校验中…";status.textContent="";
  panel.warning.hidden=true;panel.hints.hidden=false;panel.editorCard.classList.remove("has-error");
  timer=setTimeout(async()=>{
   if(!active||!n.graph)return;
   const s=source(n);
   try{
    if(!s){status.textContent="素材信息未连接，显示原文";panel.live.textContent=panel.input.value;return}
    const errors=widget(n.getInputNode(0),"text_only")?.value?[]:(s.errors||[]);
    controller=new AbortController();
    const res=await api.fetchApi("/amiaomiao/studio/preview",{method:"POST",signal:controller.signal,
     headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:s.mode,seconds:s.seconds,prompt:panel.input.value,refs:s.doc.map(({kind,name})=>({kind,name}))})});
    const data=await res.json();
    if(id!==seq)return;
    if(!res.ok)throw Error(data.error||"预览不可用");
    paintReferences(panel,data.marks);
    panel.live.textContent=data.text;
    const missing=data.marks?.filter(m=>m[2]==="missing").length||0;
    status.style.color=missing?"#ff818b":"#efbd75";
    status.textContent=[...(missing?["有 "+missing+" 处未匹配，提示词仍会提交"]:[]),...errors,...data.warnings].join(" · ");
   }catch(e){if(id===seq&&active){status.textContent="预览暂不可用 · "+e.message;panel.live.textContent=panel.input.value}}
  },220);
 };
 const insert=panel.template.bind(panel);
 panel.template=kind=>{
  if(panel.input.value.trimStart().startsWith("{")&&!confirm("当前是 JSON，插入纯文本会改变格式。仍要插入吗？"))return;
  insert(kind);
 };
 const json=document.createElement("button");
 json.type="button";json.className="ahp-tool ahp-template";json.textContent="JSON 分镜";
 json.onclick=()=>{
  if(panel.input.value.trim()&&!confirm("用 JSON 模板替换当前正文？"))return;
  const length=source(n)?.seconds||10;
  panel.setValue(JSON.stringify({global_caption:"主体与环境",shot_timeline:[{time:"0-"+length,action:"动作",camera:"运镜"}],audio_event_timeline:[]},null,2));
  panel.onChange(panel.input.value);panel.input.focus();
 };
 panel.tools.querySelector(".ahp-templates").append(json);
 const refresh=()=>{
  if(!n.graph)return;
  const s=source(n);
  const signature=JSON.stringify([s?.mode,s?.seconds,s?.doc,s?.errors]);
  if(panel.input.value!==w.value)panel.setValue(w.value||"");
  if(last!==signature){last=signature;panel.setValue(w.value||"");panel.refresh()}
 };
 const clock=setInterval(refresh,500);
 const dispose=()=>{if(!active)return;active=false;clearInterval(clock);clearTimeout(timer);controller?.abort();panel.dispose()};
 signal.addEventListener("abort",dispose,{once:true});
 n.studioEditor={panel,refresh,dispose,status};
 n.setSize([920,650]);
}
app.registerExtension({name:"Amiaomiao.Studio.Prompt",beforeRegisterNodeDef(cls,data){
 if(data.name!=="AmiaomiaoStudioPrompt")return;
 const p=cls.prototype,{onNodeCreated:create,onConfigure:configure,onRemoved:remove}=p;
 p.onNodeCreated=function(...args){const r=create?.apply(this,args);mount(this);return r};
 p.onConfigure=function(...args){const r=configure?.apply(this,args);queueMicrotask(()=>this.studioEditor?.refresh());return r};
 p.onRemoved=function(...args){this.studioEditor?.dispose();return remove?.apply(this,args)};
}});
