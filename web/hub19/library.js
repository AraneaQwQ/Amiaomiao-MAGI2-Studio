import {probe} from "../studio_probe.js";
// MAGI2 project adapter for the original ximiao H3 LibraryBrowser.
import {LibraryBrowser,el,button,icon} from "./library_browser.js";
import {validate} from "./order.js";
const media=["图片","视频","音频"], limits=[50,10,10];
let opened;
function action(title,glyph,fn,cls="ahl-btn"){
 const control=button(title,glyph,cls);
 control.onclick=fn;
 return control
}
class Projects extends LibraryBrowser {
 build(){
  super.build();
  this.overlay.classList.add("am19lib");
  this.overlay.setAttribute("aria-label","MAGI2 统一项目库");
  this.overlay.querySelector(".ahl-title").textContent="MAGI2 统一项目库";
  this.lib={...this.lib,unit:"项素材",field:"total"};
  this.chosen=new Map();
  this.overlay.querySelector(".ahl-tools").append(action("新建项目","plus",()=>this.showCreate(),"ahl-btn is-primary-outline"));
  this.overlay.addEventListener("keydown",e=>e.stopPropagation());
  this.overlay.ondragover=e=>{e.preventDefault();e.stopPropagation()};
  this.overlay.ondrop=e=>{e.preventDefault();e.stopPropagation()};
  this.lazy=new IntersectionObserver(entries=>{
   for(const {target:v,isIntersecting} of entries)if(isIntersecting){
    this.lazy.unobserve(v);v.src=v.dataset.src
   }
  });
 }
 close(){
  if(this.busy&&!this.ctx.signal.aborted)return;
  clearTimeout(this.toastTimer);this.lazy.disconnect();
  this.overlay.querySelectorAll("video,audio").forEach(x=>x.pause());
  super.close();if(opened===this)opened=null;
  this.back?.focus?.({preventScroll:true})
 }
 async run(fn){
  if(this.busy||this.ctx.busy())return;
  this.busy=true;this.overlay.inert=true;
  let done=false;
  try{done=await fn()}catch(e){this.toast(e.message||String(e),true)}
  finally{this.overlay.inert=false;this.busy=false}
  if(done)this.close()
 }
 async refresh(){
  const {ctx}=this,d=ctx.state().d;
  this.loading=true;this.renderGrid();
  let list=[];
  try{list=await ctx.listProjects()}catch(e){this.toast("无法读取磁盘项目，仍可浏览当前素材 · "+e.message,true)}
  if(!this.overlay.isConnected)return;
  const disk=list.find(x=>x.id===d.id);
  const local={id:d.id,name:d.name,revision:d.revision,updated:d.updated||Date.now(),counts:ctx.kinds.map(k=>d[k].length),cover:d.image[0]};
  this.projects=[disk?.revision>d.revision?{...disk,newer:true}:local,...list.filter(x=>x.id!==d.id)].map(x=>({
   ...x,counts:x.counts??ctx.kinds.map(k=>x[k]?.length||0),total:(x.counts??ctx.kinds.map(k=>x[k]?.length||0)).reduce((a,b)=>a+b,0),updated_at:x.updated?new Date(x.updated).toISOString():"",
   cover_url:x.cover?ctx.view(x.cover):""
  }));
  this.loading=false;
  this.countPill.textContent=this.projects.length+" 个项目";
  this.renderGrid();this.renderDetail()
 }
 renderGrid(){
  super.renderGrid();
  const cards=this.grid.querySelectorAll(".ahl-card[data-name]");
  if(cards.length&&![...cards].some(c=>c.tabIndex===0))cards[0].tabIndex=0
 }
 primary(id){
  const row=this.projects.find(x=>x.id===id);
  if(!row||id===this.current&&!row.newer)return;
  if(id!==this.current&&!confirm("打开「"+row.name+"」并切换全部素材？提示词正文会保留。"))return;
  this.run(async()=>{await this.ctx.openProject(row);return true})
 }
 primaryButtons(row,current){
  const save=action("保存当前","save",()=>this.run(async()=>{
   await this.ctx.saveCurrent();
   this.toast("已保存 "+this.ctx.state().d.name);
   await this.refresh()
  }));
  const copy=action("当前另存为","copy",()=>this.showCreate(true));
  if(current&&!row.newer)return [save,copy];
  return [action(current?"重载磁盘版":"打开项目","folder-open",()=>this.primary(row.id),"ahl-btn is-primary-outline"),copy]
 }
 showCreate(copy=false){
  super.showCreate();
  const input=this.createRow.querySelector("input");
  input.maxLength=72;
  if(copy){
   input.value=(this.ctx.state().d.name+" 副本").slice(0,72);
   input.dispatchEvent(new Event("input"));input.select()
  }
  this.createRow.onsubmit=e=>{
   e.preventDefault();
   const name=input.value.trim();if(!name)return;
   this.run(async()=>{await this.ctx.makeProject(name,copy);return true})
  }
 }
 async fillContents(row,box){
  const {ctx}=this;
  this.lazy.disconnect();this.chosen.clear();this.source=null;
  this.record=row;this.kind=-1;this.query="";
  const meta=this.detail.querySelector(".ahl-meta-line");
  meta.firstChild.textContent=row.counts.map((n,i)=>media[i]+" "+n).join(" · ");
  const hint=this.detail.querySelector(".ahl-in-use");
  if(hint)hint.textContent=row.newer?"磁盘有更新":ctx.isDirty()?"待保存":row.revision?"使用中":"未入库";
  const tools=el("div","am5-tools"),tabs=el("div","ahl-seg"),find=el("input","ahl-input");
  find.type="search";find.placeholder="搜索别名、用途或文件";
  find.oninput=()=>{this.query=find.value.trim().toLowerCase();this.paintContents(row,box)};
  ["全部",...media].forEach((name,j)=>{
   const b=action(name,"",()=>{
    this.kind=j-1;for(const c of tabs.children)c.setAttribute("aria-pressed",String(c===b));this.paintContents(row,box)
   },"ahl-seg-btn");b.setAttribute("aria-pressed",String(!j));tabs.append(b)
  });
  tools.append(tabs,find);box.before(tools);
  const bar=el("div","am5-bar");
  this.total=el("span","");
  this.add=action("加入当前库","plus",()=>this.transfer(false));
  this.use=action("直接启用","play",()=>this.transfer(true),"ahl-btn is-primary");
  this.clear=action("清空","times",()=>{this.chosen.clear();this.paintContents(row,box)},"ahl-btn is-quiet");
  bar.append(this.total,this.clear,this.add,this.use);this.detail.append(bar);
  this.updateActions();
  box.textContent="正在读取素材…";
  try{
   const doc=row.id===this.current&&!row.newer?ctx.state().d:await ctx.read(row.id);
   if(!box.isConnected||row!==this.record)return;
   if(doc?.id!==row.id)throw Error("找不到项目，请刷新");
   this.source=doc;
   const order=new Map(doc.order.map((v,i)=>[v,i]));
   const rank=x=>order.get(ctx.alias(x.e))??Infinity;
   this.items=ctx.kinds.flatMap((kind,i)=>doc[kind].map((e,j)=>({e,kind,i,id:kind+"-"+j}))).sort((x,y)=>rank(x)-rank(y));
   this.paintContents(row,box)
  }catch(e){box.textContent="读取失败 · "+e.message}
 }
 updateActions(){
  const n=this.chosen.size,first=this.ctx.state().d.mode==="first";
  this.total.textContent=n?"已选 "+n+" 项":"点卡片多选";
  this.clear.disabled=!n;
  this.add.disabled=!n||this.record.id===this.current;
  this.use.disabled=!n||this.record.newer||(first&&(n!==1||[...this.chosen.values()][0].i!==0));
  this.use.querySelector("span").textContent=first?"设为首帧":"直接启用";
  this.use.title=first?"首帧模式只能选一张图片":"按选中顺序启用，已有素材保留原设置"
 }
 paintContents(row,box){
  if(!this.source||row!==this.record)return;
  const {ctx}=this;
  this.lazy.disconnect();box.replaceChildren();this.updateActions();
  const grid=el("div","ahl-thumbs"+(this.contentCols===3?" is-3col":""));
  const match=x=>(this.kind<0||x.i===this.kind)&&[ctx.alias(x.e),x.e.tag,x.e.note,x.e.filename].join(" ").toLowerCase().includes(this.query);
  const items=this.items.filter(match);
  if(this.contentReversed)items.reverse();
  if(!items.length){box.append(el("div","ahl-contents-empty",this.items.length?"没有符合条件的素材":"这个项目还没有素材"));return}
  for(const x of items){
   const {i,e,id}=x,title=ctx.alias(e);
   const tile=el("button","ahl-thumb");tile.type="button";tile.title=title+" · "+e.filename;
   tile.setAttribute("aria-pressed",String(this.chosen.has(id)));
   const cover=el("div","ahl-thumb-media");
   if(i===2)cover.append(icon("volume-up"));
   else{
    const pic=el(i?"video":"img");pic.draggable=false;
    pic.onerror=()=>{pic.replaceWith(el("span","","预览不可用"))};
    if(i){pic.muted=true;pic.preload="metadata";pic.dataset.src=ctx.view(e)+"#t="+(+e.start||.05);this.lazy.observe(pic)}
    else{pic.loading="lazy";pic.src=ctx.view(e)}
    cover.append(pic)
   }
   const active=this.source.mode==="first"?i===0&&ctx.key(e)===this.source.first:!e.skip;
   cover.append(el("span","ahl-thumb-dur",media[i]+(e.duration?" · "+e.duration+"s":"")+(active?"":" · 停用")));
   const cap=el("div","ahl-thumb-cap");cap.append(el("span","",title));
   tile.append(cover,cap);
   tile.onclick=()=>{
    if(this.chosen.has(id))this.chosen.delete(id);else this.chosen.set(id,x);
    tile.setAttribute("aria-pressed",String(this.chosen.has(id)));this.updateActions()
   };
   tile.draggable=true;
   tile.ondragstart=ev=>{if(!this.chosen.has(id))tile.click();ev.dataTransfer.setData("application/x-am19-pick",this.record.id)};
   grid.append(tile)
  }
  for(const b of [this.add,this.use]){
   b.ondragover=e=>{if(!b.disabled)e.preventDefault()};
   b.ondrop=e=>{if(!b.disabled&&e.dataTransfer.getData("application/x-am19-pick")===row.id)b.click()}
  }
  box.append(grid);box.scrollTop=0
 }
 transfer(enable){
  this.run(async()=>{
   const {ctx}=this,{key,alias,change,status}=ctx,state=ctx.state(),record=this.record,sourceDoc=this.source,picked=this.chosen;
  const {d}=state;
  if(!sourceDoc||!picked.size)return;
  if(record.id===d.id&&record.newer)throw Error("请先重载磁盘版本或另存当前项目");
  const snapshot=JSON.stringify(d),draft=structuredClone(d),seen=new Set(state.rows.map(x=>alias(x.e)));
  let count=0,reused=0,renamed=0;
  for(const {kind,i,e} of picked.values()){
   const group=draft[kind];let item=group.find(a=>key(a)===key(e)&&a.start===e.start&&a.duration===e.duration&&(kind==="image"||alias(a)===alias(e)));
   if(!item){
    if(group.length>=500)throw Error(media[i]+"库存已满，本批未写入");
    item=structuredClone(e);item.skip=true;
    const original=alias(item);let num=2;
    while(seen.has(alias(item)))item.label=original+" "+num++;
    if(alias(item)!==original)renamed++;
    seen.add(alias(item));group.push(item);draft.order.push(alias(item));count++
   }else reused++;
   if(!enable)continue;
   if(d.mode==="first"){draft.first=key(item);continue}
   if(item.skip)draft.order=draft.order.filter(x=>x!==alias(item)).concat(alias(item));item.skip=false;
   const active=group.filter(a=>!a.skip);
   if(active.length>limits[i])throw Error(media[i]+"超过上限，可改为加入当前库");
   if(i){
    let total=0;
    for(const a of active){
     if(a.v2seconds==null)a.v2seconds=(await probe(a,kind)).duration;
     const secs=getSeconds({kind,i,e:a});
     if(secs==null)throw Error("请先加入库并核实时长");
     if(secs<1.999||secs>30.001)throw Error("先加入当前库，再裁切至 2–30 秒");
     total+=secs
    }
    if(total>60.001)throw Error(media[i]+"合计超过 60 秒，请先加入当前库")
   }
  }
  if(!enable&&!count){this.toast("所选素材已在当前库，保留现有设置");return}
   if(ctx.signal.aborted||ctx.state().d!==d||JSON.stringify(d)!==snapshot)throw Error('当前项目已变化，请重新选择');
   validate(draft,alias);
   Object.assign(d,draft);change();
   status.textContent="新增 "+count+" 项 · 复用 "+reused+" 项"+(renamed?" · 自动重名处理 "+renamed+" 项":"");
   return true
  })
 }
}
const getSeconds=({e})=>{
 const available=e.v2seconds==null?Infinity:e.v2seconds-(+e.start||0);
 const seconds=Math.min(available,+e.duration||Infinity);
 return Number.isFinite(seconds)?seconds:null
};
export function library(ctx){
 let state,dialog;
 function open(){
  if(ctx.busy()||opened?.busy)return;
  opened?.close();
  const back=document.activeElement;
  dialog=new Projects({scope:"image",current:state.d.id,selectionOnly:true,url:x=>x,ctx:{...ctx,state:()=>state}});
  dialog.back=back;opened=dialog;return dialog
 }
 ctx.signal.addEventListener("abort",()=>{if(dialog===opened)dialog?.close()},{once:true});
 return {open,create:()=>open()?.showCreate(),update:v=>state=v}
}
