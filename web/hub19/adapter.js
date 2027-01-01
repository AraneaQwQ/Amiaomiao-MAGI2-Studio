import {RefHubPanel} from "./panel.js";
import {PURPOSES} from "./refs_state.js";
import {validate,reorder} from "./order.js";
import {library} from "./library.js";
const defaults={target_megapixels:.45,resampling_method:"Lanczos",upscale_small_images:false};
function btn(t,fn){
 const b=document.createElement("button");b.type="button";b.textContent=t;b.onclick=fn;return b
}
export function hub19(ctx){
 const {root,key,alias,status,signal}=ctx;
 if(!document.querySelector("#am19theme")){
  const link=document.createElement("link");link.id="am19theme";link.rel="stylesheet";link.href=new URL("./theme.css",import.meta.url);document.head.append(link)
 }
 root.className="am19";root.replaceChildren();
 const host=document.createElement("div"),foot=document.createElement("div");
 host.className="am19host";foot.className="am19foot";
 const header=document.createElement("div");
 header.className="am19mode";
 const label=document.createElement("strong");
 label.textContent="生成模式";
 const modes=document.createElement("div");
 modes.className="am19choices";
 modes.setAttribute("role","group");
 modes.setAttribute("aria-label","生成模式");
 const switches=["first","all"].map((id,i)=>{
  const b=btn(i?"全能参考":"首帧生成",()=>ctx.mode(id));
  b.className="am19choice";
  b.dataset.mode=id;
  modes.append(b);
  return b;
 });
 const guide=document.createElement("span");
 guide.className="am19guide";
 guide.setAttribute("aria-live","polite");
 const tools=document.createElement("div");
 tools.className="am19first";
 const select=document.createElement("select");
 select.setAttribute("aria-label","选择首帧图片");
 select.onchange=()=>choose(select.value);
 const add=btn("＋ 添加首帧",ctx.pick);
 tools.append(select,add);
 header.append(label,modes,guide,tools);
 foot.replaceChildren(btn("撤销",ctx.undo),btn("重做",ctx.redo),status);
 const sequence=document.createElement("details");
 sequence.className="studio-sequence";
 const summary=document.createElement("summary"),list=document.createElement("div");
 list.setAttribute("role","list");
 sequence.append(summary,list);
 root.append(header,host,sequence,foot);
 function renderOrder(d,on){
  sequence.hidden=d.mode!=="all"||on.length<2;
  summary.textContent="引用顺序 · "+on.length+" 项";
  const counts={image:0,video:0,audio:0};
  const focus=list.contains(document.activeElement);
  const top=list.scrollTop;
  list.replaceChildren();
  on.forEach((item,i)=>{
   const k=item.kind, name=alias(item.e);
   const token={image:"Image",video:"Video",audio:"Audio"}[k]+(++counts[k]);
   const entry=document.createElement("div");
   entry.setAttribute("role","listitem");
   const code=document.createElement("code"),label=document.createElement("span");
   code.textContent="@"+token;
   label.textContent=label.title=name;
   entry.append(code,label);
   for(const delta of [-1,1]){
    const direction=delta<0?"上移":"下移";
    const b=btn(direction,()=>{
     ctx.move(item,delta);
     const target=list.children[i+delta];
     target?.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
     target?.scrollIntoView({block:"nearest"});
    });
    b.disabled=i+delta<0||i+delta>=on.length;
    b.setAttribute("aria-label",direction+" "+name);
    entry.append(b);
   }
   list.append(entry);
  });
  if(focus)list.scrollTop=top;
 }
 const baseline={};
 let panel,state,ui={},writing=false,byId,seq,modeId;
 const shelf=library(ctx);
 const mutate=fn=>{writing=true;try{fn();ctx.change()}finally{writing=false}};
 const settings={get:k=>state.d.settings.image?.[k]??defaults[k],set:(k,v)=>mutate(()=>{(state.d.settings.image??={})[k]=v})};
 class Original extends RefHubPanel{
  bindImagePointerDrag(...args){
   if(state.d.mode!=="first")return super.bindImagePointerDrag(...args)
  }
  zones(kind,...args){
   const parts=super.zones(kind,...args);
   if(state.d.mode!=="first")return parts;
   if(kind!=="image"){
    for(const part of parts){
     const title=part.querySelector(".ahr-zone-title");
     if(title)title.textContent="首帧模式不参与生成";
    }
    return parts
   }
   const [active,parked]=parts;
   if(!parked)return parts;
   const list=active.querySelector(".ahr-image-grid,.hub-img-list");
   list.querySelector(".hub-zone-filter-none")?.remove();
   const add=[...list.children].find(c=>!c.hasAttribute("data-am-first"));
   for(const card of parked.querySelectorAll("[data-am-first]"))list.insertBefore(card,add||null);
   active.querySelector(".ahr-zone-action")?.remove();
   active.querySelector(".ahr-zone-title").textContent="点击图片选择首帧";
   active.querySelector(".ahr-zone-count").textContent=list.querySelectorAll("[data-am-first]").length+" 张";
   return [active]
  }
  imageCard(card,active){return this.firstChoice(super.imageCard(card,active),card)}
  imageRow(card,active){return this.firstChoice(super.imageRow(card,active),card)}
  firstChoice(node,card){
   if(state.d.mode!=="first")return node;
   const id=key(byId.get(card.id)),media=node.querySelector(".hub-img-media,.hub-row-thumb");
   node.dataset.amFirst=id;
   node.classList.remove("is-skipped");
   media.classList.add("am-first-hit");
   media.tabIndex=0;media.setAttribute("role","button");
   media.title="选为首帧";media.setAttribute("aria-label","选为首帧 · "+card.name);
   const badge=document.createElement("span");
   badge.className="am-first-badge";badge.textContent="✓ 首帧";media.append(badge);
   const preview=btn("裁剪",()=>this.openImagePreview(card));
   preview.className="hub-tbtn am-first-preview";
   preview.title="放大预览与裁剪";preview.setAttribute("aria-label",preview.title);
   node.querySelector(".hub-img-acts,.hub-row-acts").firstElementChild.replaceWith(preview);
   media.addEventListener("click",ev=>{ev.stopImmediatePropagation();choose(id)},true);
   media.addEventListener("keydown",ev=>{
    if(ev.altKey||ev.ctrlKey||ev.metaKey)return;
    const items=[...host.querySelectorAll(".am-first-hit")],i=items.indexOf(media);
    const cols=Math.max(1,items.filter(x=>x.closest("article").offsetTop===items[0].closest("article").offsetTop).length);
    const to={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:items.length-1,Enter:i," ":i}[ev.key];
    if(!Number.isInteger(to))return;
    ev.stopPropagation();ev.preventDefault();
    const next=items[Math.max(0,Math.min(items.length-1,to))];
    next.focus({preventScroll:true});next.scrollIntoView({block:"nearest",inline:"nearest"});
    choose(next.closest("[data-am-first]").dataset.amFirst);
   });
   markCard(node);
   return node
  }
  bindDrop(){}
  shortImageBadge(card){const i=this.labels.get(card.id);return i?"I"+(i.slot+1):"停用"}
  ensureBoundPresetLoaded(){}
  refProject(){return state.d.name}
  fileUrl(card){return super.fileUrl(card,"/view")}
  pickFiles(){ctx.pick()}
  addVideo(){ctx.pick()}
  buildProjectCardBlock(){
   const box=super.buildProjectCardBlock("image");
   box.querySelector(".hub-lib-card").title="打开统一项目库";
   box.querySelector(".hub-lib-sub span").textContent=ctx.kinds.map(k=>state.d[k].length).join(" / ")+" 图 · 视 · 音";
   box.querySelector(".hub-open-dir-btn").remove();
   return box
  }
  openRefLibrary(){shelf.open()}
  showCreateProject(){shelf.create()}
  saveRefProject(){ctx.saveCurrent().catch(e=>this.toast(e.message,true))}
  switchRefProject(){ctx.reload()}
  projectDirtyState(){return {bound:!!state.d.revision,dirty:ctx.isDirty()||!state.d.revision}}
  requestDeleteRefCard(kind,card){
   if(!confirm("仅移除当前项目的卡片「"+card.name+"」？原文件保留。"))return;
   this.doc[kind+"s"]=this.doc[kind+"s"].filter(c=>c.id!==card.id);this.save(true)
  }
  buildCardName(card){
   const el=super.buildCardName(card);
   el.addEventListener("change",()=>{el.value=card.name=alias(byId.get(card.id))});return el
  }
  render(){
   if(this.doc.ui.page!=="audio")this.stopAudio();
   this.root.querySelectorAll("video").forEach(v=>v.pause());
   super.render();
   if(state.d.mode==="first")this.updateCounts()
  }
  updateCounts(){
   super.updateCounts();
   if(state.d.mode!=="first"||!this.tabs)return;
   const count=this.doc.images.length?"1 / 1":"0 / 1";
   for(const tab of this.tabs.children){
    const badge=tab.querySelector(".hub-ch-count");
    if(badge)badge.textContent=tab.dataset.page==="image"?count:"不输出";
   }
   if(this.stageCountBadge)this.stageCountBadge.textContent=this.doc.ui.page==="image"?count:"不输出";
   const tip=this.root.querySelector(".hub-stage-tip.is-image");
   if(tip)tip.textContent="点图选首帧 · 点裁剪可放大预览";
  }
  ensureVideoView(){}
  makeUploadTarget(){}
  uploadVideo(){ctx.pick()}
  openVideoLibrary(){shelf.open()}
  mediaFields(card,kind){
   const box=document.createElement("div");box.className="am19fields";
   const options=state.d.settings[kind]||{};
   const field=(name,k,min,max,step,def)=>{
    const label=document.createElement("label"),input=document.createElement("input");
    label.textContent=name;
    Object.assign(input,{type:"number",min,max,step,value:card[k]??options[k]??def,required:true});
    input.dataset.field=k;
    input.onchange=()=>{
     if(!input.reportValidity()){input.value=card[k]??options[k]??def;return}
     card[k]=+input.value;
     this.save(kind==="video")
    };
    label.append(input);box.append(label)
   };
   if(kind==="video"){
    field("入点 秒","start",0,999999,.01,0);field("时长 秒","duration",2,30,.01,5);
    field("FPS","fps",1,25,.1,12.5);field("MP","mp",.02,2,.01,options.target_megapixels??.45)
   }
   field("音量","gain",0,4,.01,1);
   return box
  }
  audioCard(card,active){
   const node=super.audioCard(card,active);
   node.append(this.mediaFields(card,"audio"));return node
  }
  audioStrip(card,active){
   const node=super.audioStrip(card,active);
   const drawer=node.querySelector('[class*="drawer"]:not(button)');
   if(drawer)drawer.append(this.mediaFields(card,"audio"));return node
  }
  videoCard(card,active){
   const start=+card.start||0,end=+card.duration?start+(+card.duration):card.v2seconds;
   card.view={title:card.name,video_url:ctx.view(card)+"#t="+start+(end?","+end:""),
    facts:start+"–"+(end?Number(end.toFixed(2)):"结尾")+" 秒",has_audio:card.has_audio};
   const node=super.videoCard(card,active);
   const cover=node.querySelector(".hub-vid-cover");
   cover.classList.remove("is-empty");cover.querySelector(".hub-vid-empty")?.remove();
   const thumb=preview(card);cover.prepend(thumb);
   thumb.addEventListener("loadeddata",()=>{
    if(!node.isConnected)return;
    const check=node.querySelector(".hub-vid-audio input");
    if(!check)return;
    let silent=card.has_audio===false;
    try{
     if(thumb.audioTracks)silent=!thumb.audioTracks.length;
     else if(thumb.captureStream){
      const stream=thumb.captureStream();
      if(stream.getVideoTracks().length)silent=!stream.getAudioTracks().length;
      stream.getTracks().forEach(t=>t.stop())
     }
    }catch{}
    if(silent){
     check.checked=false;check.disabled=true;
     check.parentElement.lastChild.textContent="无音轨";
     check.parentElement.title="此视频未检测到音轨，不输出声音"
    }
   },{once:true});
   const drawer=node.querySelector(".hub-vid-drawer");
   if(drawer)drawer.prepend(this.mediaFields(card,"video"));
   return node
  }
  fillStrip(strip,card,label){
   const segments=card.source==="segments";
   const items=state.d.video.filter(e=>!segments||e.duration||e.start);
   const seen=new Set();
   for(const e of items){
    const id=JSON.stringify([key(e),segments&&e.start,segments&&e.duration]);
    if(seen.has(id))continue;seen.add(id);
    const t=segments?alias(e)+" · "+(e.start||0)+"s":e.filename;
    const b=btn(t,()=>{
     const old=byId.get(card.id);
     const replacement={...old,filename:e.filename,subfolder:e.subfolder||"",type:"input",v2seconds:e.v2seconds,
      start:segments?e.start||0:0,duration:segments?e.duration||0:Math.min(30,e.v2seconds||5),has_audio:e.has_audio};
     try{validate({...state.d,video:state.d.video.map(v=>v===old?replacement:v)},alias)}
     catch(err){this.toast(err.message,true);return}
     Object.assign(old,replacement);ctx.change()
    });
    b.prepend(preview({...e,start:segments?e.start:0}));strip.append(b)
   }
   label.textContent=(segments?"当前项目片段":"当前项目原片")+" · "+seen.size;
   if(!seen.size)strip.textContent="调整入点与时长后，可另存片段"
  }
  duplicateClip(card){
   const d=state.d,e=byId.get(card.id);
   if(d.video.length>=500)return this.toast("视频库存已满",true);
   const names=new Set(state.rows.map(x=>alias(x.e)));let j=1;
   while(names.has(alias(e)+" 片段"+j))j++;
   const clip={...e,label:alias(e)+" 片段"+j,skip:true};
   d.video.push(clip);d.order.push(clip.label);ctx.change();status.textContent="已复制到停用区，可独立裁切"
  }
  buildVideoOverviewBlock(){return this.buildProjectCardBlock()}
  buildAudioSoundtrackNotice(){return null}
  copyManifest(){return navigator.clipboard.writeText(state.on.map((x,i)=>alias(x.e)+" = ref_"+(i+1)).join("\n"))}
  save(redraw=false){
   ui={...this.doc.ui};
   try{sync(this);if(redraw)this.render();else{this.updateCounts();this.syncTagFilterUi(ui.page)}}
   catch(e){
    if(this.isTyping(document.activeElement)&&document.activeElement.type!=="number"){
     this.toast(e.message,true);
     const input=document.activeElement;
     input.addEventListener("blur",()=>{if(panel===this)draw(state.d,state.rows,state.on)},{once:true});return
    }
    queueMicrotask(()=>{draw(state.d,state.rows,state.on);panel.toast(e.message,true)})
   }
  }
 }
 function preview(e){
  const v=document.createElement("video");
  v.className="am19thumb";v.muted=true;v.preload="metadata";v.playsInline=true;
  v.src=ctx.view(e)+"#t="+(+e.start||.01);return v
 }
 function sync(view){
  const {d}=state;
  for(const kind of ctx.kinds){
   const cards=view.doc[kind+"s"];
   const before=seq.filter(e=>d[kind].includes(e));
   const after=cards.filter(c=>!c.skip).map(c=>byId.get(c.id));
   const next=reorder(before,after,seq);
   const edits=cards.map(c=>{
    const e=byId.get(c.id),v={...e};
    if(!c.name.trim())throw Error("名称不能为空");
    if(c.skip!==!!e.skip)v.skip=c.skip;
    if(c.name.trim()!==alias(e))v.label=c.name.trim();
    if(c.note!==(e.note||""))v.note=c.note;
    if(c.purpose!==purpose(e,kind))v.tag=PURPOSES[kind].find(([k])=>k===c.purpose)?.[1]||"";
    if(kind==="image"){if(c.crop)v.crop=c.crop;else delete v.crop}
    else{
     for(const k of ["start","duration","gain","fps","mp"])if(c[k]!=null&&c[k]!==e[k])v[k]=c[k];
     if(kind==="video"&&c.use_audio!==(e.keep_audio??d.settings.video?.keep_audio??true))v.keep_audio=c.use_audio
    }
    return [e,v]
   });
   if(edits.length===d[kind].length&&edits.every(([e,v])=>JSON.stringify(e)===JSON.stringify(v))&&seq.every((e,i)=>next[i]===e)&&cards.every((c,i)=>c.id===baseline[kind][i]))continue;
   validate({...d,[kind]:edits.map(a=>a[1])},alias);
   mutate(()=>{
    for(const [e,v] of edits){if(!v.crop)delete e.crop;Object.assign(e,v)}
    baseline[kind]=cards.map(c=>c.id);d[kind]=edits.map(a=>a[0]);seq=next;
    d.order=[...next,...ctx.kinds.flatMap(k=>d[k].filter(e=>e.skip))].map(alias)
   })
  }
 }
 function purpose(e,kind){return PURPOSES[kind].find(([k,t])=>t===e.tag||k===e.tag)?.[0]||({人物:"subject.character",环境:"subject.scene"})[e.tag]||""}
 function markCard(node){
  const chosen=node.dataset.amFirst===state.d.first;
  node.classList.toggle("am-first-selected",chosen);
  node.querySelector(".am-first-hit").setAttribute("aria-pressed",String(chosen));
 }
 function markFirst(){
  const d=state.d;
  if(d.mode!=="first")return;
  select.replaceChildren(...d.image.map(e=>new Option(alias(e),key(e),false,key(e)===d.first)));
  if(!d.image.length)select.add(new Option("请先添加首帧图片",""));
  select.disabled=!d.image.length;
  host.querySelectorAll("[data-am-first]").forEach(markCard);
 }
 function choose(id){
  const d=state.d;
  if(d.mode!=="first"||d.first===id||!d.image.some(e=>key(e)===id))return;
  mutate(()=>{d.first=id});
 }
 function draw(d,rows,on){
  if(d.mode==="first"&&tools.hidden)ui.page="image";
  state={d,rows,on};shelf.update(state);renderOrder(d,on);
  if(writing){markFirst();panel?.syncProjectDirtyUi();return}
  if(modeId!==d.id){ui={page:"image"};modeId=d.id}
  const y=panel?.body?.scrollTop||0,rail=panel?.railScroll?.scrollTop||0;
  panel?.dispose();byId=new Map();
  const rank=new Map(d.order.map((s,i)=>[s,i]));
  seq=rows.map(x=>x.e).filter(e=>!e.skip).sort((a,b)=>(rank.get(alias(a))??Infinity)-(rank.get(alias(b))??Infinity));
  const first=d.mode==="first";
  const value={ui};
  for(const kind of ctx.kinds){
   const cards=[...seq.filter(e=>d[kind].includes(e)),...d[kind].filter(e=>e.skip)].map((e,i)=>{
    const id=kind+i;byId.set(id,e);
    const c={...e,id,name:alias(e),purpose:purpose(e,kind),skip:!!e.skip};
    if(kind==="video")Object.assign(c,{source:e.start||e.duration?"segments":"uploads",project:d.name,segment_id:i+1,use_audio:e.keep_audio??d.settings.video?.keep_audio??true});
    return c
   });
   value[kind+"s"]=cards;baseline[kind]=cards.map(c=>c.id)
  }
  panel=new Original({value,settings,api:{apiURL:t=>t},onChange:()=>{}});
  host.replaceChildren(panel.root);
  panel.body.scrollTop=y;panel.railScroll.scrollTop=rail;
  markFirst();
  switches.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===d.mode)));
  tools.hidden=!first;
  guide.textContent=first?"点击图片选择首帧，其他素材不参与生成":"可同时使用图片、视频和音频作为参考";
 }
 const watch=new MutationObserver(()=>panel?.syncProjectDirtyUi());
 watch.observe(status,{childList:true});
 signal.addEventListener("abort",()=>{watch.disconnect();panel?.dispose()},{once:true});
 return {draw,inPool:()=>false}
}
