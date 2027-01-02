import {zh,tips} from "./studio_zh.js";
// Adapted from Amiaomiao MAGI2 Toolbox magi-studio.js (H3).
import {app} from "../../scripts/app.js";
import {api} from "../../scripts/api.js";
import {view} from "./ui/magi-studio.js";
import {ratioGlyph,RATIO_HINTS} from "./ui/toolbox-controls.js";
import {validate} from "./hub19/order.js";
import {plan} from "./studio_plan.js";
const widget=(n,k)=>n?.widgets?.find(w=>w.name===k),v=(n,k)=>widget(n,k)?.value;
const source=(n,k)=>{const i=n?.inputs?.findIndex(x=>x.name===k);return n?.graph&&i>=0?n.getInputNode(i):null};
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),snap=n=>clamp(Math.round(n/16)*16,64,2048);

const el=(p,tag,cls="",text="")=>{
 const e=document.createElement(tag);e.className=cls;e.textContent=text;p?.append(e);return e
};
const text=(e,s)=>{if(e.textContent!==s)e.textContent=s};
function button(parent,label,fn,cls=""){
 const e=el(parent,"button",cls,label);e.type="button";e.onclick=fn;return e
}
const attentionGroups = [
 ["常用", ["Mamad Attention","SageAttention","Flash H8"]],
 ["画质对照", ["Default"]],
 ["稀疏加速", ["Sol Sparse","Spark","Similar","Sage + SOL"]]
];
const attentionHelp = {
 "Mamad Attention":"新建采样器默认使用 INT8 注意力，不支持时会尝试 Flash H8。",
 "SageAttention":"S1 和 S2 示例使用此算法，可作为切换前的对照。",
 "Flash H8":"适合希望减少注意力计算临时显存占用时使用。",
 "Default":"调用模型原始注意力实现，适合固定种子做画质对照。",
 "Sage + SOL":"实验 · 首尾 Sage，中间 SOL。仅单条 Exact、原生 UniPC 或标准 Euler，关闭 LoRA 和渐进分辨率。短序列退回 Sage。",
 "Sol Sparse":"采用稀疏注意力，建议用长镜头对比运动细节与耗时。",
 "Spark":"前 20% 步数使用预热算法，之后按保留比例计算，比例越高计算量通常越大。",
 "Similar":"前半程使用完整注意力，后半程按保留比例近似计算。"
};
function attentionOptions(sel,values){
 const labels={"Mamad Attention":"Mamad Attention（新建默认）","Default":"Default（模型原始实现）"};
 const rest=new Set(values);
 sel.replaceChildren();
 for(const [name,items] of attentionGroups){
  const group=document.createElement("optgroup");
  group.label=name;
  for(const key of items)if(rest.delete(key))group.append(new Option(labels[key]||key,key));
  if(group.children.length)sel.append(group);
 }
 for(const key of rest)sel.append(new Option(key,key));
}
function options(sel,items){
 sel.replaceChildren(...items.map(([key,label])=>new Option(label,key)))
}
function group(p,title,sub=""){
 const box=el(p,"section","mxGroup"),head=el(box,"header");
 el(head,"strong","",title);if(sub)el(head,"small","",sub);return box
}
function fold(p,label){
 const det=el(p,"details","mxFold");el(det,"summary","",label);return det
}
function syncCheckpoint(node){
 if(!node || !(node.type==="AmiaomiaoStudioSampler" ||
    (node.type==="MAGI2Sampler" && node.properties?.studio30)))return false;
 const key="save_resume_checkpoint",w=widget(node,key),mode=v(node,"attention_backend");
 if(!w || !mode || node.inputs?.some(i=>i.link!=null && [key,"attention_backend"].includes(i.name)))return false;
 const props=node.properties??={};
 if(mode==="Sage + SOL"){
  if(typeof props.amBeforeHybridResume!=="boolean")props.amBeforeHybridResume=!!w.value;
  if(w.value!==false)w.value=false;
  return true
 }
 if(typeof props.amBeforeHybridResume==="boolean"){
  w.value=props.amBeforeHybridResume;
  delete props.amBeforeHybridResume
 }
 return false
}
function bindings({n,check,refresh,select,numeric},peer,lockRate){
 function put(role,k,x){
  const node=peer(role),w=widget(node,k);
  if(!w||blocked(role,k))return;
  n.graph.beforeChange();w.value=x;w.callback?.(x,app.canvas,node);
  if(k==="attention_backend")syncCheckpoint(node);
  n.graph.afterChange();n.graph.change();node.setDirtyCanvas(true,true);refresh()
 }
 function blocked(role,k){
  const node=peer(role);
  return (k==="save_resume_checkpoint"&&syncCheckpoint(node))||!widget(node,k)||node.inputs?.some(i=>i.name===k&&i.link!=null)||(role==="refiner"&&!lockRate())
 }
 function combo(parent,role,k,label,names={}){
  const row=el(parent,"div","mxField");el(row,"span","",label);
  row.title=tips[k]||label;
  const s=select(row,label,[],()=>v(peer(role),k),x=>put(role,k,x),()=>blocked(role,k));
  let old="";
  check.push(()=>{
   const a=widget(peer(role),k)?.options?.values;
   if(Array.isArray(a)&&JSON.stringify(a)!==old){
    old=JSON.stringify(a);
    if(k==="attention_backend")attentionOptions(s,a);
    else options(s,a.map(x=>[x,k==="speed_mode"?x:names[x]||zh(x)]));
    s.value=v(peer(role),k)
   }
  })
 }
 function numberRow(parent,role,k,label,step=1){
  const row=el(parent,"div","mxField");el(row,"span","",label);
  row.title=tips[k]||label;
  const opts=widget(peer(role),k)?.options||({noise:{min:1,max:600},preview_step:{max:64},spark_keep_percent:{min:5,max:95}}[k]||{});
  const {e}=numeric(row,k,label,opts.min??0,Math.min(opts.max??Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER),step,()=>v(peer(role),k),x=>put(role,k,x),()=>blocked(role,k)); if(role==="sampler")e.style.textAlign="left";
 }
 function switchRow(parent,k,label){
  const b=button(parent,label,()=>put("sampler",k,!v(peer("sampler"),k)),"mxSwitch");
  b.setAttribute("role","switch");
  check.push(()=>{b.disabled=blocked("sampler",k);b.setAttribute("aria-checked",String(!!v(peer("sampler"),k)))})
 }
 return {put,blocked,combo,numberRow,switchRow}
}
function sampling(ctx,peer,split){
 const {box,slider,signal}=ctx;
 const {put,blocked,combo,numberRow,switchRow}=bindings(ctx,peer,()=>false);
 const sample=group(box,"采样",split?"种子与策略见原生控件":"与右侧原生节点同步");
 const read=k=>v(peer("sampler"),k);
 slider(sample,"steps","步数","步",1,32,1,[6,8,10,16,24],()=>read("steps"),x=>put("sampler","steps",x),()=>blocked("sampler","steps"));
 const note=el(sample,"p","mxNote");
 const notice=el(sample,"p","mxNote mxWarn");
 ctx.check.push(()=>{
  const ineffective=/entropack/i.test(v(peer("model"),"model"))&&/^(Balanced|Fast|Turbo)/.test(read("speed_mode"));
  notice.style.display=ineffective?"":"none";
  text(notice,ineffective?"EntroPack 在此档位仍按 Exact（完整计算）执行。":"")
 });
 combo(sample,"sampler","sampler_name","采样算法");
 combo(sample,"sampler","speed_mode","速度模式");
 combo(sample,"sampler","attention_backend","注意力算法");
 const help=el(sample,"p","mxNote");
 const warm=el(sample,"div"),keep=el(sample,"div");
 combo(warm,"sampler","spark_warmup","预热算法");
 numberRow(keep,"sampler","spark_keep_percent","保留比例 %",5);
 ctx.check.push(()=>{
  const mode=read("attention_backend");
  const paused=syncCheckpoint(peer("sampler"));
  text(help,(attentionHelp[mode]||"使用当前插件提供的注意力实现。")+
   (paused?" 已自动关闭续跑检查点，中断后需重跑。切换算法后恢复原设置。":
    mode==="Sage + SOL"?" 外接参数请手动关闭续跑检查点。":""));
  warm.hidden=mode!=="Spark";
  keep.hidden=mode!=="Spark"&&mode!=="Similar";
 });
 const extra=fold(sample,"高级采样、预览与断点");
 combo(extra,"sampler","scheduler","调度器");
 if(split){
  numberRow(extra,"sampler","top_k","专家数量");
  numberRow(extra,"sampler","video_shift","视频偏移",.5);
  numberRow(extra,"sampler","audio_shift","音频偏移",.5);
 }
 combo(extra,"sampler","grow","渐进分辨率");
 numberRow(extra,"sampler","preview_step","首次预览步数 · 0 关闭");
 switchRow(extra,"save_resume_checkpoint","保存续跑检查点");
 switchRow(extra,"live_metrics","实时指标");
 switchRow(extra,"film_preview","逐步快速预览");
 switchRow(extra,"show_simulations","性能模拟");
 const metrics=group(box,"资源预估","单条原片 · 不含精修");
 const nums=el(metrics,"div","mxResult");
 const counters=["视频 Token","音频 Token","参考 Token ≈"].map(k=>{const cell=el(nums,"div");el(cell,"small","",k);return el(cell,"b","","—")});
 const cost=el(metrics,"p","mxNote");
 if(!split){
  const status=group(box,"执行记录","以运行上报为准");
  const live=el(status,"p","mxNote","尚未收到本页采样数据");
  const actual=el(status,"p","mxNote","实际注意力与专家计算内核 · 未上报");
  api.addEventListener("magi2-live-monitor",({detail:r})=>{
   if(!r||String(r.node)!==String(peer("sampler")?.id))return;
   if(r.phase==="start")text(live,"采样启动 · "+r.width+" × "+r.height+" · "+r.fps+" FPS · "+r.steps+" 步 · "+r.speed_mode);
   if(r.phase==="done")text(live,"上次采样 · "+r.elapsed_s+" 秒 · 峰值 "+(r.vram_peak_gb??"缺测")+" GiB");
   if(r.attention_backend||r.entropack_compute)text(actual,"上报内核 · "+(r.attention_backend||"缺测")+" / "+(r.entropack_compute||"缺测"))
  },{signal});
 }
 return {
  update(steps,refs){
   const total=read("steps")??steps;
   text(note,(total>24?"手输 "+total+" 步 · ":"")+"滑块 1–24，手输至 32 · LoRA "+(peer("lora")?.mode===0?"启用":"旁路"));
   text(counters[2],refs??"缺测")
  },
  cost(a,pending){
   if(!a){
    text(cost,pending?"计算中…":"估算不可用");
    for(const c of counters.slice(0,2))text(c,"—");
    return
   }
    text(counters[0],a.video.toLocaleString());text(counters[1],a.audio.toLocaleString());
    text(cost,a.eta==null?"当前模型、注意力或批量无匹配估算":"计算显存约 "+a.vram+" GiB · 耗时约 "+(a.eta/60).toFixed(1)+" 分钟 · "+(a.calibrated?"基于历史测速":"未校准"));
    cost.title="本机 32 GiB 上游估算，不含常驻权重、参考、LoRA、速度模式差异或解码峰值。不能保证不发生 OOM。";
  }
 }
}
function buildSampler(ctx){
 const {n,box,check,hide}=ctx;
 const peer=role=>{
  if(role==="sampler")return n;
  if(role==="model"||role==="lora"){
   const input=source(n,"model");
   if(role==="lora")return input?.properties?.studio29==="lora"?input:null;
   return input?.properties?.studio29==="lora"?source(input,"model"):input
  }
  return null
 };
 hide("steps","sampler_name","scheduler","speed_mode","live_metrics","top_k","video_shift","audio_shift","attention_backend","spark_keep_percent","preview_step","save_resume_checkpoint","spark_warmup","grow","show_simulations","film_preview");
 Object.assign(box.style,{maxHeight:"680px",overflowY:"auto",overscrollBehavior:"contain"});
 const controls=sampling(ctx,peer,true);
 check.push(()=>{
  const canvas=source(n,"latent_image");
  const estimate=canvas?.studioEstimate;
  controls.update(estimate?.steps,estimate?.refs);
  controls.cost(estimate?.data,estimate?.pending);
 });
}
function comparison(box){
 const wrap=el(box,"div","mxResult");
 wrap.style.gridTemplateColumns="repeat(2,minmax(0,1fr))";
 const cells=["原片","精修成片"].map(label=>{
  const cell=el(wrap,"div");
  el(cell,"small","",label);
  const size=el(cell,"b","","—"),info=el(cell,"small","","—");
  return {cell,size,info}
 });
 return (q,a,mode)=>{
  const on=mode!=="base";
  const [base,ref]=cells;
  text(base.size,q.width+" × "+q.height);
  text(ref.size,!on?"未启用":a?.refined?a.rw+" × "+a.rh:"—");
  ref.cell.style.opacity=on?"1":".55";
  ref.size.style.color=on?"var(--mint)":"";
  for(const [i,c] of cells.entries()){
   const frames=i?a?.refined:a?.frames;
   const fps=i?q.fps*2:q.fps;
   const mp=(i?a?.rw*a?.rh:q.width*q.height)/1e6;
   text(c.info,i&&!on?"仅输出原片":frames?fps+" FPS · "+frames+" 帧 · "+mp.toFixed(2)+" MP":"—")
  }
 }
}
function lockStudioBatch(node){
 const batch=node.widgets?.find(w=>w.name==="batch_size");
 if(!batch)return;
 batch.value=1;
 batch.serializeValue=()=>1;
}
// Keep size on the native node for serialization. Only its editor is mirrored.
function mirrorRefinerSize({n,check,signal},peer){
 let current=null,restore=null;
 function release(){
  restore?.();restore=null;current=null;
 }
 function sync(){
  const ref=peer("refiner"),w=widget(ref,"size");
  const frames=n.graph?._nodes?.filter(x=>["AmiaomiaoStudioFrame","AmiaomiaoStudioCanvas"].includes(x.type));
  const usePanel=frames?.length===1&&frames[0]===n&&peer("refSave")&&
   Array.isArray(w?.options?.values)&&w.options.values.length>0&&
   !ref.inputs?.some(i=>i.name==="size"&&i.link!=null);
  if(!usePanel||current!==w)release();
  if(!usePanel||current||signal.aborted||w.hidden||w.options.hidden)return;
  const {hidden,computeSize,options}=w;
  current=w;
  w.options={...options,hidden:true};w.hidden=true;w.computeSize=()=>[0,-4];
  restore=()=>{
   w.options=options;w.hidden=hidden;w.computeSize=computeSize;
   ref.setDirtyCanvas(true,true);
  };
  ref.setDirtyCanvas(true,true);
 }
 check.push(sync);
 signal.addEventListener("abort",release,{once:true});
 const remove=n.onRemoved;
 n.onRemoved=function(...args){release();return remove?.apply(this,args)};
}

function build(ctx){
 const split=ctx.n.type==="AmiaomiaoStudioFrame"||!!ctx.n.properties?.studio30;
 const {n,box,get,check,change,select,slider,numeric,toggle,field,hide,signal,linked,refresh}=ctx;
 hide("width","height","seconds","fps","batch_size");
 Object.assign(box.style,{maxHeight:"1780px",overflowY:"auto",overscrollBehavior:"contain"});
 const header=el(box,"div","mxResult");
 const stats=["原片尺寸","原片帧数","预计时长"].map(k=>{const item=el(header,"div");el(item,"small","",k);return el(item,"b")});
 const timing=group(box,"时长与帧率");
 slider(timing,"seconds","时长","秒",.5,30,.5,[3,5,8,10,15,20,25,30]);
 slider(timing,"fps","帧率","FPS",1,30,.001,[12.5,20,24,25,30],()=>get("fps"),x=>change({fps:x}),()=>linked("fps")||lockRate());
 const tip=el(timing,"p","mxNote mxWarn");
 const short=()=>Math.min(get("width"),get("height"));
 const long=()=>Math.max(get("width"),get("height"));
 const portrait=()=>get("width")<get("height")||get("width")===get("height")&&!!n.properties.vertical;
 const follow="跟随参考图";
 // Each pair is [long, short], in official 540p and 720p order.
 const presets={"16:9":[[896,512],[1280,720]],"4:3":[[832,624],[1120,832]],"1:1":[[720,720],[960,960]],"21:9":[[1120,480],[1472,640]]};
 const ratios=Object.keys(presets);
 function ratio(){
  const saved=n.properties.amRatio;
  if(saved)return saved===follow||ratios.includes(saved)?saved:"自定义";
  return ratios.find(k=>!(k==="21:9"&&portrait())&&presets[k].some(([x,y])=>x===long()&&y===short()))||"自定义"
 }
 function aspect(name){
  if(!presets[name])return n.properties.studioAspect||long()/short();
  const [x,y]=name.split(":").map(Number);
  return x/y
 }
 const limit=a=>Math.max(64,16*Math.floor(128/a+1e-8));
 function resize(px,name=ratio(),vertical=portrait(),a=aspect(name),meta={}){
  const side=clamp(snap(px),64,limit(a));
  const other=presets[name]?.find(pair=>pair[1]===side)?.[0]??snap(side*a);
  change(vertical?{width:side,height:other}:{width:other,height:side},
   {amRatio:name,vertical,studioAspect:presets[name]?null:a,...meta})
 }
 const lock=()=>linked("width")||linked("height");
 const pic=group(box,"画面","宽高按 16 像素对齐");
 const direction=el(pic.querySelector("header"),"div","mxOrientation");
 const choices=[false,true].map(vert=>button(direction,vert?"竖屏":"横屏",()=>{
  if(vert!==portrait())change({width:get("height"),height:get("width")},{vertical:vert,amRatio:ratio()})
 }));
 const grid=el(pic,"div","mxRatios");grid.setAttribute("role","group");grid.setAttribute("aria-label","画幅比例");
 [...ratios,follow].forEach(name=>{
  const ref=name===follow;
  const b=button(grid,"",()=>{
   if(ref){choose("");return}
   if(name===ratio())return;
   resize(short(),name,name!=="21:9"&&portrait())
  },"mxRatio");
  b.dataset.ratio=name;
  const icon=el(b,"span"),caption=el(b,"strong");
  el(b,"small","",ref?"参考图":RATIO_HINTS[name]||"");
  check.push(()=>{
   const vert=portrait()&&name!=="21:9";
   b.disabled=lock()||(ref&&!refs.length);
   b.setAttribute("aria-pressed",String(name===ratio()));
   const label=ref?follow:vert?name.split(":").reverse().join(":"):name;
   if(b.getAttribute("aria-label")===label)return;
   const [x,y]=ref?[4,3]:name.split(":").map(Number);
   icon.replaceChildren(ratioGlyph(x,y,vert));
   text(caption,ref?"跟随":label);
   b.setAttribute("aria-label",label)
  });
 });
 const panel=el(pic,"div","mxManual");
 const dims=el(panel,"div","mxDims");
 for(const [k,l] of [["width","宽"],["height","高"]]){
  if(k==="height")el(dims,"span","","×");
  numeric(dims,k,l,64,2048,16,()=>get(k),x=>change({[k]:x},{amRatio:"自定义",studioAspect:null}),()=>lock()||!n.properties.studioManual)
 }
 let refs=[],first=false,signature="",pending=null,active="",failure="";
 const refRow=el(pic,"div","mxField");
 el(refRow,"span","","比例来源");
 const picker=el(refRow,"select");
 picker.setAttribute("aria-label","比例来源");
 picker.style.minWidth="0";
 picker.onchange=()=>choose(picker.value);
 function readRefs(){
  const hub=source(n,"first_frame"),off=v(hub,"text_only");
  first=false;refs=[];
  if(off)return;
  try{
   const d=JSON.parse(v(hub,"project"));
   first=d.mode==="first";
   const rank=new Map(d.order.map((s,i)=>[s,i]));
   refs=d.image.map(e=>({key:(e.subfolder||"")+"/"+e.filename,name:e.label?.trim()||e.filename.replace(/\.[^.]+$/,""),e}))
    .filter(x=>first?x.key===d.first:!x.e.skip)
    .sort((a,b)=>(rank.get(a.name)??Infinity)-(rank.get(b.name)??Infinity))
  }catch{refs=[]}
 }
 function choose(key){
  readRefs();
  if(!refs.length||lock())return;
  active="";failure="";
  change({},{amRatio:follow,...(first?{}:{studioRef:key})})
 }
 function syncRef(){
  readRefs();
  const on=ratio()===follow;
  const list=JSON.stringify(refs.map(x=>[x.key,x.name]));
  if(list!==signature){
   signature=list;
   options(picker,[["","自动 · 第一张上场图片"],...refs.map((x,i)=>[x.key,(i+1)+" · "+x.name])])
  }
  const pin=first?"":n.properties.studioRef;
  const picked=refs.find(x=>x.key===pin),item=picked||refs[0];
  picker.value=picked?.key||"";
  refRow.style.display=on&&!first&&refs.length>1?"":"none";
  picker.disabled=lock();
  if(!on||!item||lock()){
   active="";failure="";pending=null;
   text(msg,on&&!item?"跟随已暂停 · 当前没有参考图，保留原尺寸":"");
   return
  }
  const key=JSON.stringify([first,item.key,n.properties.studioRef]);
  if(active===key)return;
  active=key;failure="";
  text(msg,"正在读取图片尺寸…");
  const {filename,subfolder=""}=item.e;
  const url="/amiaomiao/studio/library/image_metadata?"+new URLSearchParams({filename,subfolder,type:"input"});
  const task=api.fetchApi(url,{signal,cache:"no-store"}).then(async resp=>{
   if(!resp.ok)throw Error();
   const {width:w,height:h}=await resp.json();
   if(!(w>0&&h>0))throw Error();
   if(active!==key||task!==pending||signal.aborted||ratio()!==follow||lock())return;
   const a=Math.max(w,h)/Math.min(w,h);
   text(msg,"");
   if(n.properties.studioAspect!==a||portrait()!==(w<h))resize(short(),follow,w<h,a)
  }).catch(()=>{
   if(task===pending&&!signal.aborted&&ratio()===follow){
    failure="读取参考图失败 · 点击跟随重试或选择固定画幅";text(msg,failure)
   }
  }).finally(()=>{if(task===pending)pending=null});
  pending=task
 }
 check.unshift(syncRef);
 n.studioSyncAspect=async()=>{
  if(ratio()!==follow)return;
  syncRef();
  while(pending){await pending;syncRef()}
  if(failure)throw Error(failure)
 };
 const sizes=[352,480,512,720];
 const sizeRow=el(pic,"div","mxOrientation");
 Object.assign(sizeRow.style,{marginLeft:"0",display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))"});
 sizeRow.setAttribute("role","group");
 sizeRow.setAttribute("aria-label","短边分辨率");
 const sizeButtons=sizes.map(px=>{
  const b=button(sizeRow,String(px),()=>resize(px,ratio(),portrait(),aspect(ratio()),{studioManual:false}));
  b.setAttribute("aria-label","短边 "+px+" px");
  return b
 });
 const manual=button(sizeRow,"自定义",()=>change({},{studioManual:!n.properties.studioManual}));
 for(const b of [...sizeButtons,manual])Object.assign(b.style,{padding:"6px 2px",minWidth:"0"});
 const edit=el(pic,"div","mxField");
 el(edit,"span","","短边 (px)");
 const sideInput=numeric(edit,"shortSide","短边",64,2048,16,short,x=>resize(x),()=>lock()||!n.properties.studioManual);
 pic.append(panel);
 const guide=el(pic,"p","mxNote");
 const msg=el(pic,"p","mxNote mxWarn");
 const hint=pic.querySelector("header small");
 check.push(()=>{
  const name=ratio(),vert=portrait();
  choices.forEach((b,i)=>{b.disabled=lock()||name==="1:1"||name===follow||(name==="21:9"&&i===1);b.setAttribute("aria-pressed",String(vert===!!i))});
  const max=limit(aspect(name)),open=!!n.properties.studioManual;
  const pair=presets[name];
  const official=pair?.map(x=>x[1])||[];
  manual.disabled=lock();
  manual.setAttribute("aria-pressed",String(open));
  manual.setAttribute("aria-expanded",String(open));
  edit.style.display=panel.style.display=open?"":"none";
  sideInput.e.max=max;
  sizeButtons.forEach((b,i)=>{
   const px=sizes[i];
   b.disabled=lock()||px>max;
   b.setAttribute("aria-pressed",String(!open&&short()===px));
   const other=pair?.find(x=>x[1]===px)?.[0]??snap(px*aspect(name));
   b.title=px>max?"长边超出 2048 px":(vert?px+" × "+other:other+" × "+px)+(name==="16:9"&&px===512?" · 精修推荐":"");
  });
  const experimental=pair?short()>official[1]:get("width")*get("height")>960*960;
  text(hint,"短边 "+short()+" px"+(open?" · 16 px 对齐":""));
  const ref=refs.find(x=>!first&&x.key===n.properties.studioRef)||refs[0];
  const detail=pair?"官方 540P · "+official[0]+" px　720P · "+official[1]+" px"+(name==="16:9"?"　精修推荐 512 px":""):
   name===follow&&ref?"跟随 · "+ref.name:"手动宽高";
  guide.style.color=experimental?"#f0ad62":"";
  guide.style.overflowWrap="anywhere";
  text(guide,(experimental?"实验尺寸 · 超出官方推荐范围　":"")+detail);
  hint.title="宽高对齐 16 像素，单边最大 2048。实际宽高比可能有少量偏差。"
 });
 const outputs=group(box,"精修与保存","帧率翻倍 · 推荐 12.5 → 25");
 const peer=role=>{
  const peers=n.graph?._nodes?.filter(p=>p.properties?.studio29===role)||[];
  return peers.length===1?peers[0]:null
 };
 const out=()=>peer("baseSave")?.mode===0?(peer("refSave")?.mode===0?"both":"base"):"ref";
 const lockRate=()=>!!peer("refSave")&&out()!=="base"&&v(peer("refiner"),"enabled")!==false;
 function setOutput(mode){
  const nodes=["baseDecode","baseMovie","baseSave","refiner","refDecode","refMovie","refSave"].map(peer);
  if(nodes.some(x=>!x)){text(problem,"请检查原片与精修分支是否完整");return}
  if(mode!=="base"&&v(peer("refiner"),"enabled")!==false&&![12.5,25].includes(get("fps"))){
   if(linked("fps")||!confirm("精修支持 12.5 或 25 FPS。将原片改为 12.5 FPS 并开启精修？"))return;
   change({fps:12.5});
  }
  n.graph.beforeChange();
  nodes.forEach((x,i)=>{x.mode=(i<3?mode==="ref":mode==="base")?2:0});
  n.graph.afterChange();n.graph.change();n.setDirtyCanvas(true,true);text(problem,"");refresh()
 }
 const paths=el(outputs,"div","mxOrientation");
 const modes=[["base","只存原片"],["ref","只存精修"],["both","同时保存"]];
 const actions=modes.map(([id,title])=>button(paths,title,()=>setOutput(id)));
 const problem=el(outputs,"p","mxNote mxWarn");
 const {combo,numberRow}=bindings(ctx,peer,lockRate);
 mirrorRefinerSize(ctx,peer);
 combo(outputs,"refiner","size","放大方式",{"Trained size (about 2.1x)":"训练倍率 · 约 2.1×","Exactly 2x":"精确 2×"});
 const rates=el(outputs,"div","mxOrientation");
 const rateButtons=[12.5,25].map(f=>button(rates,f+" → "+2*f+" FPS",()=>change({fps:f})));
 const result=el(outputs,"p","mxNote");
 if(!split){
  const refMore=fold(outputs,"精修参数");
  numberRow(refMore,"refiner","noise","噪声 · 默认 220");
  numberRow(refMore,"refiner","seed","精修种子");
  combo(refMore,"refiner","text","精修提示词",{"Plain prompt":"原始描述","Same as the Sampler":"复用采样器条件"});
 }
 const legacy=split?null:sampling(ctx,peer,false);
 const read=k=>v(peer("sampler"),k);
 const compare=split?comparison(outputs):null;
 if(split){
  result.style.display="none";
  stats[0].parentElement.querySelector("small").textContent="最终尺寸";
  stats[1].parentElement.querySelector("small").textContent="成片帧数"
 }
 let last="",timer,id=0;
 signal.addEventListener("abort",()=>{clearTimeout(timer);id++},{once:true});
 function report(){
  const model=peer("model");
  const q={width:get("width"),height:get("height"),fps:get("fps"),seconds:get("seconds"),steps:read("steps"),batch:1,model:v(model,"model"),ram:v(model,"ram_gb"),attention:read("attention_backend"),size:v(peer("refiner"),"size")};
  if(q.steps==null||q.attention==null||!model)return; // Graph links are still being restored.
  const base=q.width+" × "+q.height,mode=out();
  const bypass=v(peer("refiner"),"enabled")===false;
  if(!split||mode==="base")text(stats[0],base);
  actions.forEach((b,i)=>b.setAttribute("aria-pressed",String(modes[i][0]===mode)));
  rates.style.display=lockRate()&&!bypass?"":"none";
  if(split)result.style.display=bypass&&mode!=="base"?"":"none";
  rateButtons.forEach((b,i)=>{b.disabled=linked("fps");b.setAttribute("aria-pressed",String(q.fps===[12.5,25][i]))});
  text(tip,lockRate()?(q.fps===25?"25 → 50 FPS · 非训练档，显存和耗时可能增加":q.fps===12.5?"12.5 → 25 FPS · 训练档":"精修请选择 12.5 或 25 FPS"):[12.5,25].includes(q.fps)?"原生帧率":"实验帧率 · 未验证生成质量");
  let refsText="缺测";
  const hub=source(n,"first_frame");
  try{
   const d=JSON.parse(v(hub,"project")),off=v(hub,"text_only");
   const count=off||d.mode==="first"?0:plan(d,false,validate).tokens;
   refsText=count.toLocaleString()
  }catch{}
  legacy?.update(q.steps,refsText);
  if(n.studioEstimate)n.studioEstimate.refs=refsText;
  const key=JSON.stringify([q,mode,bypass]);
  if(key===last)return;
  last=key;clearTimeout(timer);const req=++id;
  text(result,"计算中…");legacy?.cost(null,true);
  const estimate=n.studioEstimate={pending:true,steps:q.steps,refs:refsText};
  compare?.(q,null,mode);
  if(split)stats.forEach(c=>text(c,"—"));
  timer=setTimeout(async()=>{
   try{
    const resp=await api.fetchApi("/amiaomiao/studio/forecast?"+new URLSearchParams(q),{signal,cache:"no-store"});
    const a=await resp.json();
    if(req!==id)return;
    if(!resp.ok)throw Error(a.error);
    const refined=split&&mode!=="base"&&!bypass;
    if(refined&&!a.refined)throw Error("精修帧率不匹配");
    text(stats[0],refined?a.rw+" × "+a.rh:base);
    text(stats[1],(refined?a.refined:a.frames)+" 帧");text(stats[2],(refined?a.refined_duration:a.duration)+" 秒");
    text(result,mode==="base"?"精修关闭 · 只保存原片":bypass?"精修节点已关闭，精修分支输出原片":!a.refined?"请选择 12.5 或 25 FPS":"精修 "+a.rw+" × "+a.rh+" · "+a.refined+" 帧 · "+q.fps*2+" FPS");
    estimate.data=a;estimate.pending=false;
    legacy?.cost(a,false);compare?.(q,a,bypass?"base":mode)
   }catch(e){if(req===id){
    estimate.pending=false;legacy?.cost(null,false);text(result,"规格缺测");
    if(split)text(stats[0],"规格缺测");
    stats.slice(1).forEach(x=>text(x,"—"))
   }}
  },180)
 }
 check.push(report);
}
app.registerExtension({name:"Amiaomiao.Studio.Controls",setup(){
 const original=app.graphToPrompt;
 app.graphToPrompt=async function(...args){
  for(const node of app.graph?._nodes||[]){syncCheckpoint(node);if(node.studioSyncAspect)await node.studioSyncAspect()}
  return original.apply(this,args)
 }
},loadedGraphNode(node){syncCheckpoint(node)},beforeRegisterNodeDef(cls,data){
 const canvas=["AmiaomiaoStudioCanvas","AmiaomiaoStudioFrame"].includes(data.name);
 if(!canvas&&!["MAGI2Sampler","AmiaomiaoStudioSampler"].includes(data.name))return;
 const p=cls.prototype,old=p.onNodeCreated;
 p.onNodeCreated=function(...args){
  const r=old?.apply(this,args);
  const mount=()=>{
   if(canvas)lockStudioBatch(this);else syncCheckpoint(this);
   if(this.studioControl||(!canvas&&data.name!=="AmiaomiaoStudioSampler"&&!this.properties?.studio30))return;
   this.studioControl=view(this,"studio_controls",canvas?build:buildSampler)
  };
  const configure=this.onConfigure;
  this.onConfigure=function(...values){
   const result=configure?.apply(this,values);
   mount();
   return result
  };
  if(canvas){this.setSize([620,1350]);queueMicrotask(mount)}
  return r
 }
}});
