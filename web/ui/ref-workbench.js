// Live preview of the AM2_REFS widget. All persisted edits go through the existing project adapter.
const stylesheet=document.createElement("link");
stylesheet.rel="stylesheet";stylesheet.href=new URL("./ref-workbench.css",import.meta.url).href;document.head.append(stylesheet);
const media=["图片","视频","音频"],names=["Image","Video","Audio"],limits=[50,10,10],colors=["#69adff","#bca4ff","#efb66a"];
const $=(p,tag,cls="",txt="")=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;p?.append(e);return e};
function button(p,txt,fn,cls="",icon=""){
 const b=$(p,"button",cls,txt);b.type="button";b.onclick=fn;
 if(icon)b.prepend($(null,"i","pi pi-"+icon));
 return b
}
function select(p,values,fn){
 const s=$(p,"select");values.forEach((v,i)=>s.add(new Option(v,i)));s.onchange=()=>fn(+s.value);return s
}
function activate(b,v){b.setAttribute("aria-pressed",String(!!v))}
function stop(p){p.querySelectorAll("video,audio").forEach(e=>e.pause())}
const fmt=n=>Number(n.toFixed(2))+"";
export function workbench(ctx){
 const {root,status,key,alias,uid,view,change,mode,move,edit,kinds,pick,signal}=ctx;
 root.className="amRef2";root.replaceChildren();
 const title=$(root,"header","rvHead"),project=button(title,"",()=>openShelf(),"rvProject");
 const openLib=button(title,"项目库",()=>openShelf(),"rvShelfBtn","folder-open");
 const shelf=$(root,"div","rvShelf");shelf.hidden=true;
 shelf.setAttribute("role","dialog");shelf.setAttribute("aria-label","素材项目库");
 const top=$(shelf,"div","rsLine");$(top,"strong","","项目库");
 const target=$(top,"small");
 const action=(p,t,f,c="")=>button(p,t,async()=>{
  if(shelf.inert||ctx.busy())return;
  shelf.inert=true;
  try{await f()}catch(e){notice.textContent=e.message||String(e);notice.classList.add("bad")}
  finally{shelf.inert=false}
 },c);
 const newProject=copy=>{
  entry.hidden=false;entry.dataset.copy=copy?"1":"0";
  input.value=copy?(state.d.name+" 副本").slice(0,72):"";input.focus();input.select()
 };
 button(top,"新建",()=>newProject(false));button(top,"另存为",()=>newProject(true));
 action(top,"保存当前",async()=>{await ctx.saveCurrent();await fill();notice.textContent="已保存 · "+state.d.name});
 button(top,"关闭",()=>closeShelf());
 const entry=$(shelf,"div","rsLine");entry.hidden=true;
 const input=$(entry,"input");input.maxLength=72;input.placeholder="输入项目名称";
 const submit=action(entry,"确定",async()=>{
  const name=input.value.trim();if(!name){input.focus();return}
  await ctx.makeProject(name,entry.dataset.copy==="1");reset();closeShelf()
 },"rvPrimary");
 input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)submit.click()};
 button(entry,"取消",()=>entry.hidden=true);
 const body=$(shelf,"div","rsBody"),nav=$(body,"div","rsNav"),browse=$(body,"div","rsBrowse");
 const find=$(nav,"input");find.type="search";find.placeholder="搜索项目";find.oninput=paintNav;
 const projects=$(nav,"div","rsList");
 const sub=$(browse,"div","rsLine"),caption=$(sub,"strong");
 const whole=action(sub,"打开整个项目",async()=>{
  if(!record)return;
  if(!window.confirm("载入「"+record.name+"」的全部素材与上场顺序？提示词正文会保留，请核对引用。"))return;
  await ctx.openProject(record);reset();closeShelf()
 });
 const tools=$(browse,"div","rsLine"),query=$(tools,"input");query.type="search";query.placeholder="搜索素材、用途";query.oninput=paintItems;
 const type=select(tools,["全部",...media],paintItems);
 button(tools,"清空选择",()=>{picked.clear();paintItems()});
 const wall=$(browse,"div","rsItems"),bottom=$(shelf,"div","rsLine"),notice=$(bottom,"span");
 const keep=action(bottom,"加入当前库",()=>apply(false));
 const use=action(bottom,"直接上场",()=>apply(true),"rvPrimary");
 let records=[],record=null,sourceDoc=null,ticket=0,picked=new Map();
 function reset(){pool=false;sel="";filter.value=0;search.value="";render()}
 function closeShelf(){ticket++;shelf.hidden=true;entry.hidden=true;lazy.disconnect();stop(shelf);wall.replaceChildren();picked.clear();openLib.focus()}
 shelf.onkeydown=e=>{if(e.key==="Escape"){e.stopPropagation();if(!entry.hidden)entry.hidden=true;else closeShelf()}};
 shelf.ondrop=e=>{e.stopPropagation();e.preventDefault()};
 function update(){
  notice.classList.remove("bad");
  const only=state.d.mode==="first";
  notice.textContent=picked.size?"已选 "+picked.size+" 项 · 目标 "+state.d.name:"点项目浏览，勾选素材后投放";
  keep.disabled=!picked.size||record?.id===state.d.id;
  use.textContent=only?"设为首帧":"直接上场";
  use.disabled=!picked.size||(only&&(picked.size!==1||[...picked.values()][0].i!==0));
  if(only&&picked.size&&use.disabled)notice.textContent="首帧模式只能选一张图，其他素材可加入当前库"
 }
 function paintNav(){
  projects.replaceChildren();
  for(const item of records){
   if(!item.name.toLowerCase().includes(find.value.trim().toLowerCase()))continue;
   const b=button(projects,"",()=>browseProject(item),"rsProject");
   activate(b,item.id===record?.id);
   $(b,"b","",(item.id===state.d.id?"当前 · ":"")+item.name);
   $(b,"small","",item.counts.join(" / ")+"　图 · 视频 · 音频");
   b.title=item.name+" · "+new Date(item.updated).toLocaleString()
  }
  if(!projects.childElementCount)$(projects,"small","","没有匹配的项目")
 }
 async function browseProject(item){
  const id=++ticket;record=item;sourceDoc=null;lazy.disconnect();stop(wall);wall.replaceChildren();picked.clear();paintNav();update();
  query.value="";type.value="0";caption.textContent=item.name;whole.disabled=true;
  try{
   const doc=item.id===state.d.id&&!item.newer?state.d:await ctx.read(item.id);
   if(ticket!==id||shelf.hidden)return;
   if(!doc||doc.id!==item.id)throw Error("项目读取失败，请刷新项目库");
   sourceDoc=doc;whole.disabled=item.id===state.d.id&&!item.newer;
   whole.textContent=item.id===state.d.id?"重载磁盘版本":"打开整个项目";
   paintItems();
   if(item.newer)notice.textContent="磁盘有更新，重载前可将画布另存为副本"
  }catch(e){if(id===ticket)notice.textContent=e.message}
 }
 function paintItems(){
  lazy.disconnect();stop(wall);wall.replaceChildren();if(!sourceDoc)return;
  const term=query.value.trim().toLowerCase();
  const rank=new Map((sourceDoc.order||[]).map((s,i)=>[s,i]));
  const items=kinds.flatMap((kind,i)=>sourceDoc[kind].map(e=>({kind,i,e})));
  items.sort((a,b)=>(rank.get(alias(a.e))??Infinity)-(rank.get(alias(b.e))??Infinity));
  for(const x of items){
   const {e,i}=x,id=uid(x);
   if(+type.value&&+type.value!==i+1||![alias(e),e.tag,e.note,e.filename].join(" ").toLowerCase().includes(term))continue;
   const b=button(wall,"",()=>{
    if(picked.has(id))picked.delete(id);else picked.set(id,x);
    activate(b,picked.has(id));update()
   },"rsItem");
   b.style.setProperty("--kind",colors[i]);activate(b,picked.has(id));
   const thumb=$(b,"span","rsThumb");
   if(i===0){const image=$(thumb,"img");image.loading="lazy";image.src=view(e)}
   else if(i===1){const video=$(thumb,"video");video.muted=true;video.preload="none";video.dataset.src=view(e)+"#t="+(+e.start||.1);lazy.observe(video)}
   else $(thumb,"i","pi pi-headphones");
   $(thumb,"small","",media[i]);$(b,"b","",alias(e));
   const known=state.rows.find(y=>uid(y)===id);
   $(b,"small","",known?(state.on.includes(known)?"已上场":"当前库已有"):(e.tag||"可加入"));
   b.title=alias(e)+" · "+e.filename
  }
  if(!wall.childElementCount)$(wall,"small","","没有匹配的素材");
  update()
 }
 const lazy=new IntersectionObserver(entries=>entries.forEach(({target:t,isIntersecting})=>{
  if(!isIntersecting)return;lazy.unobserve(t);t.preload="metadata";t.src=t.dataset.src
 }),{root:wall});
 signal.addEventListener("abort",()=>lazy.disconnect(),{once:true});
 async function fill(){
  const id=++ticket;
  const result=await ctx.listProjects();if(ticket!==id||shelf.hidden)return;
  const d=state.d;
  records=result.map(a=>({...a,newer:a.id===d.id&&a.revision>d.revision}));
  if(!records.some(a=>a.id===d.id))records.unshift({id:d.id,name:d.name,counts:kinds.map(k=>d[k].length),updated:Date.now()});
  await browseProject(records.find(a=>a.id===d.id))
 }
 async function openShelf(){
  if(ctx.busy())return;
  stop(aside);shelf.hidden=false;entry.hidden=true;find.value="";target.textContent="当前 · "+state.d.name;
  notice.textContent="正在读取项目";keep.disabled=use.disabled=whole.disabled=true;
  try{await fill()}catch(e){notice.textContent=e.message}
 }
 function apply(enable){
  const {d}=state;
  if(!sourceDoc||!picked.size)return;
  if(record.id===d.id&&record.newer)throw Error("请先重载磁盘版本或另存当前项目");
  const draft=structuredClone(d),seen=new Set(state.rows.map(x=>alias(x.e)));
  let count=0,reused=0,renamed=0;
  for(const {kind,i,e} of picked.values()){
   const group=draft[kind];let item=group.find(a=>key(a)===key(e));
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
   item.skip=false;
   const active=group.filter(a=>!a.skip);
   if(active.length>limits[i])throw Error(media[i]+"超过上限，可改为加入当前库");
   if(i){
    let total=0;
    for(const a of active){
     const secs=getSeconds({kind,i,e:a});
     if(secs==null)continue;
     if(secs<1.999||secs>30.001)throw Error("先加入当前库，再裁切至 2–30 秒");
     total+=secs
    }
    if(total>60.001)throw Error(media[i]+"合计超过 60 秒，请先加入当前库")
   }
  }
  if(!enable&&!count){notice.textContent="所选素材已在当前库，保留现有设置";return}
  Object.assign(d,draft);sel="";pool=false;filter.value=0;search.value="";
  change();closeShelf();
  status.textContent="新增 "+count+" 项 · 复用 "+reused+" 项"+(renamed?" · 自动重名处理 "+renamed+" 项":"")
 }
 title.remove();root.classList.add("hw");
 const canvas=$(root,"div","hwCanvas"),rail=$(canvas,"div","hwRail"),mainWall=$(canvas,"div","hwWall");
 const heading=(p,t)=>$(p,"strong","hwHeading",t);
 heading(rail,"MAGI2 参考素材");
 const modes=$(rail,"div","rvSeg"),first=button(modes,"首帧生成",()=>{sel="";mode("first")}),
 multi=button(modes,"全能参考",()=>{sel="";mode("all")});
 const filter={value:0},channels=$(rail,"div","hwChannels");
 const section=$(rail,"div","hwGroup");heading(section,"素材项目库");section.append(project);
 const actions=$(section,"div","hwLine");actions.append(openLib);
 button(actions,"保存",async()=>{try{await ctx.saveCurrent()}catch(e){status.textContent=e.message}});
 button(actions,"新建",async()=>{await openShelf();newProject(false)});
 const settings=$(rail,"div","hwGroup");
 let chosenKind=0;
 function configure(d){
  settings.replaceChildren();
  const i=filter.value?filter.value-1:chosenKind,k=["image","video","audio"][i];
  const h=$(settings,"div","hwLine");heading(h,"输出设置");
  if(!filter.value)select(h,media,v=>{chosenKind=v;configure(d)}).value=i;
  else $(h,"small","",media[i]);
  const set=(key,v)=>{(d.settings[k]??={})[key]=v;change()};
  function setting(t,key,def,min,max,step){
   const row=$(settings,"label","hwSetting",t),v=d.settings[k]?.[key]??def;
   if(Array.isArray(def)){const el=select(row,def,n=>set(key,def[n]));el.value=Math.max(0,def.indexOf(v));return}
   const el=$(row,"input");
   if(typeof def==="boolean"){el.type="checkbox";el.checked=v;el.onchange=()=>set(key,el.checked)}
   else{Object.assign(el,{type:"number",min,max,step,value:v,required:true});el.onchange=()=>{if(el.reportValidity())set(key,+el.value);else el.value=v}}
  }
  if(i!==2)setting("目标像素 MP","target_megapixels",.45,.02,2,.01);
  if(!i){setting("重采样","resampling_method",["Lanczos","Bicubic","Bilinear","Nearest"]);setting("小图放大","upscale_small_images",false)}
  if(i===1){setting("采样 FPS","fps",12.5,1,25,.1);setting("保留原声","keep_audio",true)}
  if(i)setting("音量","gain",1,0,4,.01);
  $(settings,"small","","单项设置优先于频道设置")
 }
 const bar=$(mainWall,"div","hwLine"),label=heading(bar,"素材池");
 const gridBtn=button(bar,"网格",()=>{list=false;render()}),listBtn=button(bar,"列表",()=>{list=true;render()});
 button(bar,"添加素材",pick,"hwAdd","plus");
 const wallTools=$(mainWall,"div","hwLine"),search=$(wallTools,"input","rvSearch");search.type="search";search.placeholder="搜索别名、用途、备注";search.oninput=render;
 const notes=button(wallTools,"备注",()=>{mainWall.classList.toggle("hideNotes");activate(notes,!mainWall.classList.contains("hideNotes"))});activate(notes,true);
 $(wallTools,"small","","卡片大小");const size=$(wallTools,"input");Object.assign(size,{type:"range",min:150,max:310,step:10,value:190});size.oninput=()=>mainWall.style.setProperty("--tile",size.value+"px");
 const stage=$(mainWall,"div","hwStage"),aside=$(canvas,"aside"),quotas=$(rail,"div","hwQuota");
 const footer=$(root,"footer"),issues=button(footer,"",()=>{if(problems.length){sel=uid(problems[0].x);pool=false;filter.value=0;search.value="";render()}},"rvIssues");
 footer.append(status);
 const restoreOne=button(footer,"",()=>{ctx.undo();restoreOne.textContent=""},"rvRestore");
 const undo=button(footer,"撤销",ctx.undo,"","undo"),redo=button(footer,"重做",ctx.redo,"","refresh");
 let pool=false,list=false,sel="",state=null,problems=[],drag="",lastID="";
 const peaks=new Map(),durations=new Map(),failed=new Set();
 const getSeconds=x=>{
  const e=x.e,total=durations.get(uid(x))||e.v2seconds,start=+e.start||0;
  return total?Math.max(0,Math.min(total-start,+e.duration||total)):null
 };
 function measure(x){
  const id=uid(x);
  if(!x.i||durations.has(id)||x.e.v2seconds||failed.has(id))return;
  durations.set(id,0);
  const m=document.createElement(x.i===1?"video":"audio");m.preload="metadata";
  m.onloadedmetadata=()=>{if(Number.isFinite(m.duration)){durations.set(id,m.duration);if(!signal.aborted)summary()}};
  m.onerror=()=>{failed.add(id);if(!signal.aborted)summary()};m.src=view(x.e)
 }
 async function wave(c,x){
  const id=[uid(x),x.e.start,x.e.duration].join("|");
  try{
   if(!peaks.has(id))peaks.set(id,(async()=>{
    const res=await fetch(view(x.e),{signal});
    if(!res.ok||+res.headers.get("Content-Length")>12000000)throw Error();
    const data=await res.arrayBuffer();if(data.byteLength>12000000)throw Error();
    const ac=new OfflineAudioContext(1,1,12000),buf=await ac.decodeAudioData(data);
    const a=buf.getChannelData(0),start=Math.floor((x.e.start||0)*buf.sampleRate),end=Math.min(a.length,start+Math.ceil((getSeconds(x)||30)*buf.sampleRate));
    return Array.from({length:66},(_,i)=>{let high=0;for(let j=start+Math.floor((end-start)*i/66);j<start+(end-start)*(i+1)/66;j++)high=Math.max(high,Math.abs(a[j]));return high})
   })());
   const v=await peaks.get(id);if(!c.isConnected)return;
   const g=c.getContext("2d"),peak=Math.max(.001,...v);g.fillStyle=colors[2];
   v.forEach((a,i)=>{const h=3+Math.round(100*a/peak);g.fillRect(i*6,70-h/2,3,h)})
  }catch{if(c.isConnected)c.replaceWith($(null,"i","pi pi-volume-up"))}
 }
 function summary(){
  const {d,on}=state;quotas.replaceChildren();problems=[];
  const seen=new Set();
  for(const x of on){
   const label=alias(x.e);
   if(seen.has(label)||/[{}@,，\n]/.test(label))problems.push({x,msg:label+" 的别名重复或无效"});
   seen.add(label)
  }
  for(let i=0;i<3;i++){
   const items=on.filter(x=>x.i===i),cap=d.mode==="first"?(i?0:1):limits[i];
   let total=0,pending=0;
   if(i)for(const x of items){
    const sec=getSeconds(x);
    if(sec==null){pending++;if(failed.has(uid(x)))problems.push({x,msg:alias(x.e)+" 未读到时长"})}
    else {total+=sec;if(sec<1.999||sec>30.001)problems.push({x,msg:alias(x.e)+" 需裁至 2–30 秒"})}
   }
   if(items.length>cap)problems.push({x:items[cap],msg:media[i]+" 超出数量限制"});
   if(total>60.001)problems.push({x:items.at(-1),msg:media[i]+" 超出 "+fmt(total-60)+" 秒"});
   const block=$(quotas,"div","rvMeter");block.style.setProperty("--kind",colors[i]);
   const row=$(block,"div");$(row,"i","pi pi-"+["image","video","headphones"][i]);
   $(row,"b","",i===2?"独立音频":media[i]);
   $(row,"strong","",cap?items.length+" / "+cap:"暂不使用");
   if(i&&cap)$(row,"small","",pending?"时长待核实":fmt(total)+" / 60 秒");
   const track=$(block,"div","rvRail");$(track,"div").style.width=Math.min(100,100*Math.max(items.length/(cap||1),total/60))+"%";
   block.classList.toggle("bad",items.length>cap||total>60.001)
  }
  issues.textContent=problems[0]?.msg||(d.mode==="first"&&!on.length?"请选择首帧":on.length+" 项上场");
  issues.classList.toggle("bad",!!problems.length);issues.title=problems.map(z=>z.msg).join("\n")
 }
 function inspect(x){
  stop(aside);aside.replaceChildren();aside.hidden=!x;canvas.classList.toggle("editing",!!x);
  if(!x)return;
  const {e,i}=x,head=$(aside,"div","rvLine");$(head,"strong","",media[i]+"属性");button(head,"关闭",()=>{sel="";render()});
  const player=$(aside,["img","video","audio"][i],"rvPlayer");player.src=view(e);
  if(i){player.controls=true;player.onloadedmetadata=()=>{player.currentTime=+e.start||0};player.ontimeupdate=()=>{if(e.duration&&player.currentTime>=(+e.start||0)+ +e.duration)player.pause()}}
  function field(name,k,min,max,placeholder=""){
   const row=$(aside,"label","rvField",name),inp=$(row,"input");
   inp.value=k==="label"?alias(e):e[k]??"";inp.placeholder=placeholder;
   if(min!=null)Object.assign(inp,{type:"number",min,max,step:.01});
   inp.onchange=()=>{
    const v=inp.value.trim();
    if(!inp.reportValidity())return;
    if(k==="label"){
     if(!v||/[{}@,，\n]/.test(v)||state.rows.some(a=>a.e!==e&&alias(a.e)===v)){status.textContent="请使用不重复的有效别名";inp.value=alias(e);return}
     if(v!==alias(e)&&!confirm("改名可能影响提示词引用，保留原正文并继续吗？")){inp.value=alias(e);return}
     state.d.order=state.d.order.map(a=>a===alias(e)?v:a)
    }
    if(v)e[k]=min==null?v:+v;else delete e[k];
    change()
   }
  }
  field("素材别名","label");field("用途","tag");field("备注","note");
  if(i!==2)field("参考 MP","mp",.02,2,"跟随全局");
  if(i){field("入点 / 秒","start",0,999999,"0");field("截取 / 秒","duration",2,30,"至结尾");field("音量","gain",0,4,"跟随全局")}
  if(i===1){
   field("参考 FPS","fps",1,25,"跟随全局");
   const audio=button(aside,"保留视频原声",()=>{e.keep_audio=!(e.keep_audio??state.d.settings.video?.keep_audio??true);change()},"rvCheck");
   activate(audio,e.keep_audio??state.d.settings.video?.keep_audio??true)
  }
  button(aside,["裁切与缩放","视频截取与设置","音频截取与设置"][i],()=>edit(i),"rvMore","sliders-h");
  if(state.d.mode==="all"&&!e.skip){
   const row=$(aside,"div","rvLine");button(row,"前移",()=>move(x,-1));button(row,"后移",()=>move(x,1))
  }
 }

 function render(){
  if(!state)return;
  const {d,on,rows}=state,one=d.mode==="first";restoreOne.textContent="";
  if(lastID!==d.id){sel="";lastID=d.id;search.value=""}
  const y=stage.scrollTop;stop(stage);stage.replaceChildren();
  project.textContent=d.name+"  ▾";project.title="打开项目库";
  activate(first,one);activate(multi,!one);activate(gridBtn,!list);activate(listBtn,list);size.disabled=list;
  undo.disabled=!ctx.canUndo();redo.disabled=!ctx.canRedo();
  summary();inspect(rows.find(x=>uid(x)===sel));configure(d);
  const term=search.value.trim().toLowerCase(),cat=+filter.value;
  channels.replaceChildren();heading(channels,"素材频道");
  ["全部素材",...media].forEach((t,j)=>{
   const test=x=>!j||x.i===j-1;
   const b=button(channels,t,()=>{filter.value=j;sel="";render()},"hwChannel",["th-large","image","video","headphones"][j]);
   b.style.setProperty("--tone",colors[j-1]||"#51d9bc");activate(b,j===cat);
   $(b,"b","",on.filter(test).length+" / "+rows.filter(test).length)
  });
  label.textContent=(cat?media[cat-1]:"混合")+"素材池";
  const match=x=>(!cat||x.i===cat-1)&&[x.e.filename,alias(x.e),x.e.tag,x.e.note].join(" ").toLowerCase().includes(term);
  const order=new Map(d.order.map((a,j)=>[a,j]));
  const off=rows.filter(x=>!on.includes(x)).sort((a,b)=>(order.get(alias(a.e))??Infinity)-(order.get(alias(b.e))??Infinity));
  function flip(items,enable){
   if(one){if(items.length===1&&!items[0].i){d.first=key(items[0].e);change()}return}
   const used=[...on],accepted=[],errors=[];
   for(const x of items){
    if(enable){
     const same=used.filter(a=>a.i===x.i),sec=getSeconds(x);
     if(same.length>=limits[x.i]){errors.push("数量已满");continue}
     if(x.i&&(sec==null||same.some(a=>getSeconds(a)==null))){errors.push("时长待核实");continue}
     if(x.i&&(sec<1.999||sec>30.001||same.reduce((t,a)=>t+getSeconds(a),sec)>60.001)){errors.push("单段需 2–30 秒，同类合计最多 60 秒");continue}
     used.push(x)
    }
    accepted.push(x);x.e.skip=!enable
   }
   if(accepted.length){
    const rest=a=>a.filter(x=>!accepted.includes(x));
    d.order=(enable?[...used,...rest(off)]:[...rest(on),...off,...accepted]).map(x=>alias(x.e));
    sel="";change()
   }
   if(errors.length)status.textContent=errors.length+" 项未启用 · "+errors[0]
  }
  const counters=[0,0,0],codes=new Map();
  on.forEach(x=>codes.set(uid(x),"@"+names[x.i]+ ++counters[x.i]));
  for(const enabled of [true,false]){
   const items=(enabled?on:off).filter(match);
   const group=$(stage,"div",enabled?"hwEnabled":"hwDisabled"),line=$(group,"div","hwLine");
   heading(line,(enabled?(one?"首帧":"启用 · 会输出"):"停用 · 不输出，卡片保留")+"  "+items.length+" 项");
   if(!one)button(line,(cat||term?"筛选项":"全部")+(enabled?"停用":"启用"),()=>flip(items,!enabled),"hwBulk",enabled?"pause":"play").disabled=!items.length;
   const grid=$(group,"div","hwGrid"+(list?" asList":""));
   if(!items.length)$(grid,"small","hwEmpty",enabled?"暂无启用素材":"暂无停用素材");
   // Group only the visible cards. Keep reference order and bulk actions unchanged.
   const visible=[...items].sort((a,b)=>a.i-b.i);
   for(const [index,x] of visible.entries()){
   if(index && visible[index-1].i!==x.i){
    const divider=$(grid,"div","hwDivider",media[x.i]);
    Object.assign(divider.style,{gridColumn:"1 / -1",borderTop:"1px solid var(--line)",paddingTop:"8px",marginTop:"4px",color:colors[x.i],fontWeight:"600"});
   }
   const {e,i}=x,id=uid(x),rank=on.indexOf(x),active=rank>=0,card=$(grid,"article","hwTile");
   card.style.setProperty("--kind",colors[i]);card.dataset.key=id;
   const head=$(card,"div","hwLine");
   $(head,"b","hwCode",active?(one?"首帧":codes.get(id)):media[i]);
   const nm=$(head,"input");nm.value=alias(e);nm.title="素材别名";nm.onchange=()=>{
    const v=nm.value.trim();
    if(!v||/[{}@,，\n]/.test(v)||rows.some(a=>a!==x&&alias(a.e)===v)){nm.value=alias(e);status.textContent="别名无效或重复";return}
    if(v===alias(e))return;
    if(!confirm("改名可能影响提示词引用，保留正文并继续吗？")){nm.value=alias(e);return}
    d.order=d.order.map(a=>a===alias(e)?v:a);e.label=v;change()
   };
   const cover=button(card,"",()=>{sel=id;render()},"rvCover");cover.title="预览与编辑 · "+alias(e);
   if(i===2){
    const c=$(cover,"canvas");c.width=396;c.height=140;wave(c,x)
   }else{
    const m=$(cover,i?"video":"img");m.loading="lazy";m.draggable=false;if(e.tag==="人物")m.dataset.portrait="1";
    if(i){m.muted=true;m.preload="metadata";m.playsInline=true}
    m.onerror=()=>{if(m.isConnected)m.replaceWith($(null,"span","","预览不可用"))};
    m.src=view(e)+(i?"#t="+(+e.start||.1):"")
   }
   const badge=$(cover,"span","rvBadge",active?(one?"首帧":String(rank+1).padStart(2,"0")):media[i]);
   badge.title=active&&!one?"ref_"+(rank+1):media[i];
   if(i)$(cover,"span","rvDuration",(i===1?"▶  ":"♫  ")+(getSeconds(x)==null?"待检测":fmt(getSeconds(x))+" s"));
   const desc=$(card,"div","hwDesc"),row=$(desc,"div","hwLine");
   const tag=$(row,"input");tag.placeholder="用途";tag.value=e.tag||"";tag.onchange=()=>{e.tag=tag.value.trim();change()};
   const act=button(row,one?(active?"首帧":i?"停用":"选用"):active?"停":"启",()=>flip([x],!active),"hwAct");
   act.title=one?"设为首帧":active?"停用并保留":"启用并排到末尾";act.disabled=one&&(active||!!i);activate(act,active);
   const note=$(desc,"input","hwNote");note.placeholder="＋ 添加备注（选填）";note.value=e.note||"";note.onchange=()=>{e.note=note.value.trim();change()};
   if(active&&!one&&!cat&&!term){
    card.draggable=true;card.title="拖动调整顺序，点击编辑";
    card.ondragstart=ev=>{drag=id;ev.dataTransfer.setData("text/plain",id);ev.dataTransfer.effectAllowed="move"};
    card.ondragend=()=>{drag=""};
    card.ondragover=ev=>{if(drag){ev.preventDefault();card.classList.add("target")}};
    card.ondragleave=()=>card.classList.remove("target");
    card.ondrop=ev=>{
     if(!drag)return;ev.stopPropagation();ev.preventDefault();card.classList.remove("target");
     const at=on.findIndex(z=>uid(z)===drag);drag="";
     if(at<0||at===rank)return;
     const order=on.map(z=>alias(z.e));order.splice(rank,0,order.splice(at,1)[0]);
     d.order=order.concat(d.order.filter(z=>!order.includes(z)));change()
    }
   }
  }
  }
  stage.scrollTop=y
 }
 signal.addEventListener("abort",()=>stop(root),{once:true});
 return {draw(d,rows,on){state={d,rows,on};rows.forEach(measure);render()},inPool:()=>pool}
}
