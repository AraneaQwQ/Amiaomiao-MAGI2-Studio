import {hub19} from "./hub19/adapter.js";
import {workbench} from "./ui/ref-workbench.js";
import {app} from "../../scripts/app.js";
import {api} from "../../scripts/api.js";
import {addPanel} from "./long_video/dom_panel.js";
import {RefLoaderPanel,SPECS,accepts} from "./long_video/ref_loader.js";
const kinds=["image","video","audio"],labels=["图片","视频","音频"];
const specs=["Images","Video","Audio"].map(k=>SPECS["AmiaomiaoMAGI2"+k]);
const id=()=>crypto.randomUUID().replaceAll("-","");
const fresh=name=>({name,id:id(),revision:0,mode:"all",first:"",image:[],video:[],audio:[],settings:{},order:[]});
const key=e=>(e.subfolder||"")+"/"+e.filename;
const alias=e=>e.label?.trim()||e.filename.replace(/\.[^.]+$/,"");
const view=e=>api.apiURL("/view?"+new URLSearchParams({filename:e.filename,subfolder:e.subfolder||"",type:"input"}));
function el(p,t,s="",c=""){const e=document.createElement(t);e.className=c;e.textContent=s;p?.append(e);return e}
function btn(p,t,fn,c=""){const b=el(p,"button",t,"hub-btn v-btn "+c);b.type="button";b.onclick=fn;return b}
el(document.head,"style",`
.ahr.u16{container-type:inline-size;display:flex;font-size:13px}
.u16 button,.u16 input,.u16win>.bar button{background:var(--ahr-raised);color:var(--ahr-text);border:1px solid var(--ahr-line-strong);border-radius:6px;padding:6px 9px;font:inherit;min-width:0}
.u16 button,.u16win button{cursor:pointer}
.u16 button:hover,.u16 button.active{border-color:var(--ahr-accent);color:var(--ahr-accent);background:var(--ahr-accent-soft)}
.u16 button.primary{background:var(--ahr-accent);color:var(--ahr-bg);font-weight:650}
.u16 .bar,.u16win>.bar{display:flex;gap:6px;align-items:center;padding:9px;flex-wrap:wrap}
.u16 strong,.u16win>.bar strong{margin-right:auto;overflow-wrap:anywhere}
.u16 .split{display:grid;grid-template-columns:210px minmax(0,1fr);flex:1;min-height:0;border-block:1px solid var(--ahr-line)}
.u16 aside,.u16 main{padding:9px;overflow:auto;overscroll-behavior:contain}
.u16 aside{background:var(--ahr-panel);border-right:1px solid var(--ahr-line)}
.u16 aside input{box-sizing:border-box;width:100%;margin-top:8px}
.u16 .library{display:grid;gap:6px}
.u16 .project{display:grid;grid-template-columns:38px 1fr;text-align:left;gap:6px;overflow-wrap:anywhere;align-items:center}
.u16 .project img,.u16 .empty{width:38px;height:40px;object-fit:cover;border-radius:5px;background:var(--ahr-input)}
.u16 small{display:block;color:var(--ahr-muted);font-size:11px}
.u16 section{background:var(--ahr-panel);border:1px solid var(--ahr-line);border-radius:9px;margin-bottom:9px}
.u16 .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(137px,1fr));gap:8px;padding:0 9px 9px}
.u16 .card{border-radius:6px;min-width:0;overflow:hidden;background:var(--ahr-input)}
.u16 .card img,.u16 .card video,.u16 .tile{width:100%;height:92px;object-fit:contain;display:grid;place-items:center}
.u16 .tile{font-size:22px;color:var(--ahr-audio)}
.u16 .card b{display:block;padding:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.u16 .card .bar{padding:4px;gap:4px}
.u16 .card button{padding:4px;font-size:12px}
.u16 .hero .cards{display:block}
.u16 .hero img{height:clamp(200px,42vh,470px)}
.u16 summary{cursor:pointer;color:var(--ahr-muted);padding:10px}
.u16 .status{padding:7px 10px;color:var(--ahr-muted);font-size:12px;overflow-wrap:anywhere}
.u16 .warn{color:var(--ahr-audio)}
.ahr.u16win{position:fixed!important;inset:0;margin:auto;width:min(1150px,96vw)!important;height:min(860px,94vh)!important;z-index:1100;box-shadow:0 0 0 100vmax #040b16ba}
.u16win>.h3rl-loader{flex:1;min-height:0}
@container(max-width:600px){.u16 .split{grid-template-columns:1fr;grid-template-rows:minmax(110px,32%) 1fr}.u16 .library{grid-template-columns:repeat(auto-fit,minmax(158px,1fr))}}
`);
async function request(path="",data=null){
 const res=await api.fetchApi("/amiaomiao/studio/library/unified"+path,data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{cache:"no-store"});
 const obj=await res.json();if(!res.ok)throw Error(obj.error||"项目库不可用");return obj
}
class Editor extends RefLoaderPanel{async refreshPreset(){}}
function mount(n){
 const w=n.widgets.find(x=>x.name==="project");
 w.options={...w.options,hidden:true};w.hidden=true;w.computeSize=()=>[0,-4];if(w.inputEl)w.inputEl.style.display="none";
 const root=el(null,"div","","ahr ahr-hub u16"),{signal}=addPanel(n,"unified",root,480);
 let d=fresh("未命名项目"),timer,dirty=false,writing=null,dialog=null,filter="all",open=false,busy=false,list=[],ver=0;
 const top=el(root,"div","","bar"),title=el(top,"strong"),single=btn(top,"首帧生成",()=>mode("first")),multi=btn(top,"全能参考",()=>mode("all"));
 const picker=el(root,"input");picker.type="file";picker.multiple=true;picker.style.display="none";picker.accept=specs.map(s=>s.accept).join(",");
 btn(top,"＋ 添加素材",()=>picker.click(),"primary");
 const split=el(root,"div","","split"),rail=el(split,"aside"),stage=el(split,"main");
 el(rail,"strong","项目库");const name=el(rail,"input");name.maxLength=72;name.setAttribute("aria-label","项目名称");
 name.onchange=()=>{d.name=name.value.trim()||d.name;name.value=d.name;change()};
 const actions=el(rail,"div","","bar");actions.style.padding="8px 0";
 btn(actions,"新建",()=>create(false));btn(actions,"复制",()=>create(true));btn(actions,"保存",()=>{dirty=true;flush().catch(fail)});
 const library=el(rail,"div","","library"),status=el(root,"div","","status");
 const undo=[],redo=[],cache=new Map();
 let previous="",chosen="",kindFilter="all",search="",tag="",side=true,manual=0,listView=false;
 let body,tools,tabs,controls,q,tags,gridBtn,rowsBtn,density,scale,size,auto,back,next,shelf,grip,inspector,width;
 function setupV2(){const observer=new ResizeObserver(fit);observer.observe(stage);signal.addEventListener("abort",()=>observer.disconnect(),{once:true});
 body=el(split,"div","","wall"),tools=el(body,"div","","tools"),tabs=el(tools,"div","","bar"),controls=el(tools,"div","","bar");
 body.append(stage);
 grip=el(split,"div","","divider"),inspector=el(split,"aside","","inspector");
 split.append(rail);split.classList.add("bench");
 q=el(controls,"input");q.type="search";q.placeholder="搜索名称或备注";q.oninput=()=>{search=q.value.toLowerCase();draw()};
 tags=el(controls,"select");tags.onchange=()=>{tag=tags.value;draw()};
 gridBtn=btn(controls,"网格",()=>{listView=false;draw()}),rowsBtn=btn(controls,"列表",()=>{listView=true;draw()});
 density=el(tools,"div","","bar"),scale=el(density,"input");scale.type="range";scale.min=.5;scale.max=2;scale.step=.05;scale.value=1;scale.setAttribute("aria-label","卡片大小");
 size=el(density,"output"),auto=btn(density,"自动",()=>{manual=0;fit()});
 scale.oninput=()=>{manual=+scale.value;fit()};
 btn(density,"全部下场",()=>{if(d.mode==="all"){for(const x of all())x.e.skip=true;change()}});
 back=btn(top,"撤销",()=>historyStep(undo,redo)),next=btn(top,"重做",()=>historyStep(redo,undo));
 shelf=btn(top,"项目库",()=>{side=!side||!!chosen;chosen="";show()});
 const manageButton=btn(top,"分类管理",()=>{side=true;chosen="";show();rail.querySelector(".manage")?.scrollIntoView({block:"nearest"})});
 const manage=el(rail,"div","","bar manage");labels.forEach((l,i)=>btn(manage,l,()=>edit(i)));
 grip.tabIndex=0;grip.title="拖动调整宽度，双击复位";grip.setAttribute("role","separator");
 width=34;bindGrip();
 root.classList.add("mxMedia");
 const shell=el(root,"div","","v-shell"),modeBar=el(null,"div","","v-line v-side-head");
 shell.append(top,modeBar,split,status);
 top.classList.add("v-line","v-top");title.classList.add("v-brand","v-grow");
 const segment=(parent,...buttons)=>{const group=el(parent,"div","","hub-seg v-segment");group.append(...buttons);return group};
 segment(modeBar,single,multi);modeBar.append(tabs);tabs.className="hub-seg v-segment";
 const views=segment(controls,gridBtn,rowsBtn);
 for(const item of [density,controls])item.classList.add("v-line");
 for(const item of [q,name,tags,scale])item.classList.add("v-field");
 for(const [b,k] of [[single,"image"],[multi,"objects-column"],[back,"undo"],[next,"refresh"],[shelf,"folder"],[gridBtn,"th-large"],[rowsBtn,"list"],[top.querySelector(".primary"),"plus"]]){
   const i=el(null,"i","","pi pi-"+k);i.setAttribute("aria-hidden","true");b.prepend(i)
 }
 rail.classList.add("v-library");inspector.classList.add("v-column");
 grip.classList.add("v-divider","vertical");split.classList.add("v-split");
 const projects=el(null,"div","","mxLibrary");
 rail.prepend(projects);projects.append(rail.querySelector("strong"),manageButton);
 const detail=el(tools,"details","","mxDensity");el(detail,"summary","缩略图大小与批量操作");detail.append(density);
 top.querySelector(".primary").lastChild.textContent="添加素材";
 top.append(top.querySelector(".primary"));
 
 }
 function resize(x){width=Math.max(25,Math.min(55,x));split.style.setProperty("--rail",width+"%")}
 function bindGrip(){grip.onpointerdown=e=>{e.preventDefault();grip.setPointerCapture(e.pointerId)};
 grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId)){const r=split.getBoundingClientRect();resize(100*(r.right-e.clientX)/r.width)}};
 grip.ondblclick=()=>resize(34);
 grip.onkeydown=e=>{if(e.key.startsWith("Arrow")){e.preventDefault();resize(width+(e.key==="ArrowLeft"?2:-2))}};
 }
 function historyStep(from,to){
  if(!from.length||dialog||busy)return;
  to.push(previous);const obj=JSON.parse(from.pop());
  Object.assign(obj,{revision:d.revision,updated:d.updated});d=obj;name.value=d.name;previous="";change()
 }
 function remember(){
  if(previous&&previous!==JSON.stringify(d)){undo.push(previous);if(undo.length>40)undo.shift();redo.length=0}
 }
 const uid=x=>x.kind+":"+key(x.e);
 function show(){
  const item=all().find(x=>uid(x)===chosen);
  if(!item)chosen="";
  split.classList.toggle("closed",!side);shelf.classList.toggle("active",side&&!item);
  rail.hidden=!side||!!item;inspector.hidden=!side||!item;
  inspector.querySelectorAll("video,audio").forEach(x=>x.pause());inspector.replaceChildren();
  stage.querySelectorAll(".card").forEach(x=>x.classList.toggle("selected",x.dataset.id===chosen));
  if(!item||!side)return;
  const {i,e}=item,h=el(inspector,"div","","bar");el(h,"strong",labels[i]+"编辑");btn(h,"返回项目库",()=>{chosen="";show()});
  const preview=el(inspector,["img","video","audio"][i]);preview.src=view(e);if(i)preview.controls=true;
  function field(title,value,save,min,max){
   const row=el(inspector,"label",title),input=el(row,"input");input.value=value??"";
   if(min!=null){input.type="number";input.min=min;input.max=max;input.step=.01;input.placeholder="跟随全局"}
   input.onchange=()=>{
    if(min!=null&&input.value&&!input.checkValidity()){input.reportValidity();return}
    save(min==null?input.value.trim():input.value===""?null:Number(input.value));change()
   }
  }
  field("素材别名",alias(e),v=>{const old=alias(e);e.label=v;d.order=d.order.map(a=>a===old?alias(e):a)});
  field("用途标签",e.tag,v=>e.tag=v);field("备注",e.note,v=>e.note=v);
  if(i!==2)field("像素 MP",e.mp,v=>e.mp=v,.02,2);
  if(i)field("音量",e.gain,v=>v==null?delete e.gain:e.gain=v,0,4);
  if(i===1)field("帧率",e.fps,v=>v==null?delete e.fps:e.fps=v,1,25);
  const bar=el(inspector,"div","","bar");
  btn(bar,["裁切与缩放","截取与原声","波形与截取"][i],()=>edit(i));
  btn(bar,"移除引用",()=>{if(confirm("仅移除该引用，保留原文件？")){d[item.kind]=d[item.kind].filter(x=>x!==e);change()}});
 }
 function fit(){
  const grid=stage.querySelector(".live");if(!grid)return;
  const plan=fitTiles(grid.clientWidth,Math.max(180,stage.clientHeight-88),Math.max(1,grid.childElementCount),manual,false,78);
  grid.style.setProperty("--cols",plan.columns);grid.style.setProperty("--cover",Math.max(105,Math.min(plan.cover,stage.clientHeight-140))+"px");
  size.textContent=manual?Math.round(manual*100)+"%":plan.columns+" 列";auto.classList.toggle("active",!manual)
 }
 
 function wall(rows,on,off){
  const y=stage.scrollTop;stage.replaceChildren();
  tabs.replaceChildren();
  for(const [j,label] of ["全部",...labels].entries()){
   const k=j?kinds[j-1]:"all";
   btn(tabs,label+" "+rows.filter(x=>k==="all"||x.kind===k).length,()=>{kindFilter=k;draw()},kindFilter===k?"active":"")
  }
  const available=[...new Set(rows.map(x=>x.e.tag).filter(Boolean))];
  if(!available.includes(tag))tag="";
  tags.replaceChildren(new Option("全部用途",""),...available.map(x=>new Option(x,x)));tags.value=tag;
  const matches=x=>(kindFilter==="all"||x.kind===kindFilter)&&(!tag||x.e.tag===tag)&&[alias(x.e),x.e.note,x.e.filename].join(" ").toLowerCase().includes(search);
  gridBtn.classList.toggle("active",!listView);rowsBtn.classList.toggle("active",listView);density.parentElement.hidden=listView;
  for(const b of root.querySelectorAll(".v-segment button"))b.setAttribute("aria-pressed",String(b.classList.contains("active")));
  density.lastChild.disabled=d.mode==="first";
  const used=new Set();
  function render(grid,x){
   const k=uid(x),index=on.indexOf(x),sig=JSON.stringify([x.e,index,d.mode]);
   let c=cache.get(k);
   if(!c||c.sig!==sig||c.entry!==x.e){
    card(grid,x);const box=grid.lastChild;
    box.dataset.id=k;box.dataset.kind=x.kind;
    box.classList.add("v-tile");box.classList.toggle("v-parked",index<0);
    const badge=el(box,"span",labels[x.i],"v-tag");badge.style.pointerEvents="none";box.querySelector("b").textContent=(index<0?"已下场":d.mode==="first"?"首帧":"ref_"+(index+1))+" · "+alias(x.e);
    const inspect=()=>{chosen=k;side=true;show()};
    box.querySelector("button").onclick=inspect;
    box.onclick=e=>{if(!e.target.closest("button"))inspect()};
    c={box,sig,entry:x.e};cache.set(k,c)
   }
   grid.append(c.box);used.add(k)
  }
  const grid=el(stage,"div","","cards live"+(listView?" aslist":""));
  if(new Set(on.map(x=>alias(x.e))).size!==on.length)stage.prepend(el(null,"div","别名重复，请在侧栏修改","status warn"));
  on.filter(matches).forEach(x=>render(grid,x));
  btn(grid,"＋ 添加文件",()=>picker.click(),"addtile v-add");
  const parked=el(stage,"details");parked.open=open;
  const disabled=off.filter(matches);
  el(parked,"summary","已下场 "+disabled.length+" 项");
  const grid2=el(parked,"div","","cards"+(listView?" aslist":""));
  const populate=()=>{if(!grid2.childElementCount)disabled.forEach(x=>render(grid2,x))};
  if(open)populate();parked.ontoggle=()=>{if(parked.isConnected){open=parked.open;if(open)populate()}};
  for(const k of cache.keys())if(!used.has(k))cache.delete(k);
  fit();stage.scrollTop=y;show();back.disabled=!undo.length;next.disabled=!redo.length
 }

 function tell(msg,error=false){status.textContent=msg;status.classList.toggle("warn",error)}
 const fail=e=>tell(e.message||String(e),true);
 function commit(){w.value=JSON.stringify(d);n.setDirtyCanvas?.(true,true)}
 function change(){remember();ver++;dirty=true;draw();commit();previous=w.value;n.graph?.change?.();clearTimeout(timer);tell("等待自动保存");timer=setTimeout(()=>flush().catch(fail),450)}
 async function flush(){
  clearTimeout(timer);if(writing)await writing;if(!dirty)return;
  const obj=d,seq=ver;
  writing=request("",obj).then(res=>{
   if(d!==obj)return;Object.assign(obj,res);commit();previous=w.value;dirty=seq!==ver;
   if(!dirty)tell("已保存 · "+d.name);refresh()
  }).finally(()=>writing=null);
  await writing;if(dirty&&d===obj)return flush()
 }
 async function create(copy){
  if(busy)return;
  const value=window.prompt(copy?"副本名称":"新项目名称",copy?d.name+" 副本":"新项目");if(!value?.trim())return;
  try{
   if(!copy)await flush();else if(writing)await writing.catch(()=>{});
   const next=copy?structuredClone(d):fresh(value.trim());
   next.id=id();next.revision=0;next.name=value.trim().slice(0,72);
   load(next);change();await flush()
  }catch(e){fail(e)}
 }
 function load(obj){undo.length=redo.length=0;chosen="";kindFilter="all";tag=search="";if(q)q.value="";clearTimeout(timer);dirty=false;d=obj;ver++;name.value=d.name;open=false;filter="all";draw();commit();previous=w.value;paintList()}
 async function switchTo(item){
  if(busy)return;
  try{
   busy=true;
   if(dirty&&item.id===d.id&&item.revision>d.revision){
    if(!window.confirm("载入磁盘版本会放弃本窗口未保存的更改，继续吗？"))return;
    clearTimeout(timer);dirty=false
   }else await flush();
   const obj=await request("?id="+item.id);
   if(!obj)throw Error("项目不存在");if(dirty)throw Error("切换期间素材发生变化，请重新选择");
   load(obj);n.graph?.change?.();tell("已打开 · "+d.name)
  }catch(e){fail(e)}finally{busy=false}
 }
 function paintList(){
  library.replaceChildren();
  for(const item of list){
   const b=btn(library,"",()=>switchTo(item),"project"+(item.id===d.id?" active":""));
   if(item.cover)el(b,"img").src=view(item.cover);else el(b,"span","","empty");
   const txt=el(b,"span",item.name);el(txt,"small",item.counts[0]+" 图 · "+item.counts[1]+" 视频 · "+item.counts[2]+" 音频");
   el(txt,"small",new Date(item.updated).toLocaleString("zh-CN",{hour12:false}))
  }
 }
 async function refresh(){
  try{
   list=await request();paintList();
   const current=list.find(x=>x.id===d.id);
   if(current&&current.revision>d.revision&&!dirty){
    tell(v2?"磁盘有新版，点顶部项目名重新载入或另存副本。":"磁盘中有更新版本。点左侧项目重新载入，或先复制当前画布。",true)
   }
  }catch(e){fail(e)}
 }
 function mode(m){if(m===d.mode)return;d.mode=m;open=false;change()}
 function all(){return kinds.flatMap((kind,i)=>d[kind].map(e=>({kind,i,e})))}
 function active(x){return d.mode==="first"?x.i===0&&key(x.e)===d.first:!x.e.skip}
 function move(x,delta){
  const seq=all().map(x=>alias(x.e)),order=[...new Set([...d.order.filter(a=>seq.includes(a)),...seq])];
  const enabled=new Set(all().filter(active).map(s=>alias(s.e)));
  const i=order.indexOf(alias(x.e));let j=i+delta;
  while(j>=0&&j<order.length&&!enabled.has(order[j]))j+=delta;
  if(j>=0&&j<order.length){[order[i],order[j]]=[order[j],order[i]];d.order=order;change()}
 }
 function card(parent,x){
  const {i,e}=x,box=el(parent,"div","","card");
  if(!i){const img=el(box,"img");img.loading="lazy";img.alt=alias(e);img.src=view(e)}
  else if(i===1){const vid=el(box,"video");vid.preload="metadata";vid.muted=true;vid.src=view(e)}
  else el(box,"div","♫","tile");
  el(box,"b",alias(e)).title=alias(e);
  const bar=el(box,"div","","bar");btn(bar,"编辑",()=>edit(i));
  if(d.mode==="first"){
   if(!i&&!active(x))btn(bar,"设首帧",()=>{d.first=key(e);change()})
  }else{
   btn(bar,e.skip?"上场":"下场",()=>{e.skip=!e.skip;change()});
   if(!e.skip){btn(bar,"←",()=>move(x,-1)).title="编号前移";btn(bar,"→",()=>move(x,1)).title="编号后移"}
  }
 }
 let v2=null;
 function draw(){
  const y=stage.scrollTop;
  const first=d.mode==="first";
  if(!d.image.some(e=>key(e)===d.first))d.first=d.image.length?key(d.image.find(e=>!e.skip)||d.image[0]):"";
  single.classList.toggle("active",first);multi.classList.toggle("active",!first);
  const rows=all(),on=rows.filter(active),off=rows.filter(x=>!active(x));
  const rank=new Map(d.order.map((s,i)=>[s,i]));on.sort((a,b)=>(rank.get(alias(a.e))??Infinity)-(rank.get(alias(b.e))??Infinity));
  title.textContent=d.name+" · "+on.length+" 项上场";
  if(n.properties?.amPreviewV2||n.properties?.amHub19){
   if(!v2)v2=(n.properties.amHub19?hub19:workbench)({root,status,key,alias,uid,view,change,mode,move,edit,kinds,signal,
    isDirty:()=>dirty,pick:()=>picker.click(),listProjects:()=>request(),read:id=>request("?id="+encodeURIComponent(id)),
    busy:()=>!!(busy||dialog),saveCurrent:async()=>{if(!dirty&&!d.revision)dirty=true;await flush();tell("已保存 · "+d.name)},
    openProject:async item=>{await switchTo(item);if(item.id!==d.id||d.revision<item.revision)throw Error("项目未切换，请检查保存状态")},
    makeProject:async(value,copy)=>{
     if(busy||dialog)return;
     busy=true;
     try{
      if(!copy)await flush();else if(writing)await writing.catch(()=>{});
      const next=copy?structuredClone(d):fresh(value);
      next.id=id();next.name=value;next.revision=0;
      const saved=await request("",next);
      load(Object.assign(next,saved));n.graph?.change?.();tell("已打开 · "+d.name);refresh()
     }finally{busy=false}
    },
    reload:async()=>{try{const item=(await request()).find(x=>x.id===d.id);if(item)await switchTo(item);else tell("尚无磁盘版本，请先编辑素材")}catch(e){fail(e)}},
    undo:()=>historyStep(undo,redo),redo:()=>historyStep(redo,undo),canUndo:()=>undo.length,canRedo:()=>redo.length});
   v2.draw(d,rows,on);return
  }
  if(!body)setupV2();
  wall(rows,on,off)
 }
 function edit(i,add=false){
  if(busy||dialog)return;
  const kind=kinds[i],defaults={target_megapixels:.45,resampling_method:"Lanczos",upscale_small_images:false,fps:12.5,keep_audio:true,gain:1,select_index:1};
  const values={...defaults,...d.settings[kind],media_files:JSON.stringify(d[kind]),project_name:"assets"};
  const widgets=Object.entries(values).map(([name,value])=>({name,value,options:{values:name==="resampling_method"?["Lanczos","Bicubic","Bilinear","Nearest"]:undefined},callback:()=>update()}));
  let panel;
  function update(){
   if(!panel)return;
   const meta=new Map(d[kind].map(e=>[key(e),{note:e.note,tag:e.tag}]));
   d[kind]=JSON.parse(widgets.find(x=>x.name==="media_files").value).map(e=>({...meta.get(key(e)),...e}));
   d.settings[kind]=Object.fromEntries(widgets.filter(x=>x.name in defaults).map(x=>[x.name,x.value]));
   change()
  }
  panel=new Editor({widgets,unified:true},specs[i]);
  const wrap=el(document.body,"div","","ahr u16win"),head=el(wrap,"div","","bar");
  el(head,"strong",d.name+" · "+labels[i]+"设置");
  const close=()=>{
   if(panel.pendingImports&&!signal.aborted){panel.toast("请等待上传完成");return}
   panel.dispose();wrap.remove();dialog=null;window.removeEventListener("keydown",esc)
  };
  const esc=e=>{if(e.key==="Escape"&&!panel.preview&&!wrap.querySelector("input:focus,textarea:focus"))close()};
  btn(head,"完成",close);wrap.append(panel.root);dialog=close;
  window.addEventListener("keydown",esc);
  if(add)panel.addInput.click()
 }
 async function upload(files){
  if(busy||dialog||!files.length)return;
  busy=true;let count=0;const failed=[];
  try{
   for(const f of files){
    const i=specs.findIndex(s=>accepts(s,f.name));
    if(i<0){failed.push(f.name);continue}
    tell("正在添加 "+f.name);
    try{
     const item=await RefLoaderPanel.prototype.uploadFile.call({spec:specs[i],sessionUploads:new Set()},f,"assets");
     if(signal.aborted)return;
     const group=d[kinds[i]];
     if(!group.some(x=>key(x)===key(item))){if(v2&&group.length>=500){failed.push(f.name);continue}
     if((v2&&(v2.inPool()||d.mode==="first"))||group.filter(x=>!x.skip).length>=specs[i].max)item.skip=true;
     if(v2){const used=new Set(all().map(x=>alias(x.e)));const label=alias(item);let serial=2;
      while(used.has(alias(item)))item.label=label+" "+serial++;
      d.order.push(alias(item))}
     group.push(item);count++}
    }catch{failed.push(f.name)}
   }
   if(count){change();await flush()}
   tell("新增 "+count+" 项"+(failed.length?" · 未添加 "+failed.join("、"):""),!!failed.length)
  }catch(e){fail(e)}finally{busy=false}
 }
 picker.onchange=()=>{upload([...picker.files]);picker.value=""};
 for(const t of ["dragover","drop"])root.addEventListener(t,e=>{e.preventDefault();e.stopPropagation();if(t==="drop")upload([...e.dataTransfer.files])});
 function restore(){
  try{load(w.value?JSON.parse(w.value):fresh("未命名项目"));refresh()}
  catch(e){fail(e)}
 }
 n.u16={root,restore,flush,edit,load,refresh,switchTo};
 n.setSize([950,780]);queueMicrotask(restore);
 signal.addEventListener("abort",()=>{dialog?.();if(dirty)flush().catch(fail)},{once:true})
}
export function bindStudioLibrary(cls){

 const p=cls.prototype,c=p.onNodeCreated,f=p.onConfigure;
 p.onNodeCreated=function(...args){const out=c?.apply(this,args);mount(this);return out};
 p.onConfigure=function(...args){const out=f?.apply(this,args);queueMicrotask(()=>this.u16?.restore());return out}
}

// Adapted from local ximiao H3 Toolbox web/refs/v2_state.js (GPL-3.0)
function fitTiles(width,height,count,scale = 0,portrait = false, footer = 40) {
    const gap = 10;
    const minWidth = footer>40 ? 226 : 175;
    const max = Math.min(count, Math.max(1,Math.floor((width+gap)/(minWidth+gap))));
    if (scale) {
        const columns = scale >= 2 ? 1 : Math.min(max,Math.max(1,Math.floor((width+gap)/(235*scale+gap))));
        return {columns,cover:Math.round((width+gap)/columns-10) / (portrait ? 1.1 : 1.78)};
    }
    let best = {columns:1,cover:115}, bestScore = -Infinity;
    for (let n=1; n<=max; n++) {
        const lines = Math.ceil(count/n);
        const w = (width+gap)/n-gap;
        const h = Math.min((height+gap)/lines-gap-footer,w*(portrait ? 1.45 : .94));
        if (h < 110 || h < w*(portrait ? .56 : .32)) continue;
        // Prefer readable previews over packing the maximum number of tiles into one row.
        const score = Math.min(w,h*(portrait ? .86 : 1.78)) + .18*Math.min(h,w) - 18*(lines*n-count);
        if (score > bestScore) {
            bestScore = score;
            best = {columns:n,cover:Math.floor(h)};
        }
    }
    if (bestScore === -Infinity) {
        const columns = Math.min(max,Math.max(1,Math.floor((width+gap)/230)));
        return {columns,cover:Math.max(110,Math.floor((width/columns-gap)/(portrait ? 1.1 : 1.78)))};
    }
    return best;
}


el(document.head,"style",".ahr.u16 .split.bench{grid-template-columns:minmax(0,1fr) 9px minmax(232px,var(--rail,34%));grid-template-rows:minmax(0,1fr)}\n.u16 .bench .wall{grid-area:1/1;display:flex;flex-direction:column;min-width:0;min-height:0}\n.u16 .bench aside{grid-area:1/3;border:0}\n.u16 .bench [hidden]{display:none!important}\n.u16 .bench .divider{grid-area:1/2;cursor:col-resize;touch-action:none;background:linear-gradient(var(--ahr-muted),var(--ahr-muted)) center/2px 46px no-repeat}\n.u16 .bench .divider:hover{background-color:var(--ahr-accent-soft)}\n.ahr.u16 .bench.closed{grid-template-columns:1fr}\n.u16 .closed .divider{display:none}\n.u16 .bench main{flex:1;min-height:0}\n.u16 .bench .tools{padding:6px;border-bottom:1px solid var(--ahr-line)}\n.u16 .tools .bar{padding:3px}\n.ahr.u16 .bench .bar button{font-size:12px;padding:4px 7px}\n.u16 .bench input[type=search]{width:115px;flex:1}\n.u16 .bench select{max-width:108px}\n.u16 .bench input[type=range]{flex:1;min-width:65px;accent-color:var(--ahr-accent)}\n.ahr.u16 .bench .live{grid-template-columns:repeat(var(--cols,1),minmax(0,1fr));gap:10px;margin-bottom:12px}\n.u16 .bench .card{cursor:pointer}\n.ahr.u16 .bench .card.selected{border-color:var(--ahr-accent)}\n.u16 .bench .live .card :is(img,video,.tile){height:var(--cover,160px)}\n.ahr.u16 .bench .aslist{grid-template-columns:1fr}\n.u16 .bench .aslist .card{display:grid;grid-template-columns:74px 1fr;align-items:center}\n.u16 .bench .aslist .card :is(img,video,.tile){height:76px;grid-row:1/3}\n.u16 .bench .addtile{border-style:dashed;min-height:72px}\n.u16 .inspector :is(img,video,audio){width:100%;max-height:240px;object-fit:contain}\n.u16 .inspector label{display:block;margin:9px 0;color:var(--ahr-muted)}\n.u16 .inspector label input{margin-top:3px}\n.u16 .bench .library{display:grid;grid-template-columns:1fr}\n.u16 button:disabled{opacity:.45;cursor:default}\n@container(max-width:620px){.ahr.u16 .split.bench:not(.closed){grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) 38%}.u16 .bench aside{grid-area:2/1}.u16 .bench .divider{display:none}.u16 .tools{max-height:165px;overflow:auto}}");
