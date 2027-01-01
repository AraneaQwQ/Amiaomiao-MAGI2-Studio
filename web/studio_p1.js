import {probe} from "./studio_probe.js";
import {app} from "../../scripts/app.js";
import {api} from "../../scripts/api.js";
import {plan} from "./studio_plan.js";
import {bindStudioLibrary} from "./unified.js";
const order=import("./hub19/order.js");
const media=n=>JSON.parse(n.widgets.find(w=>w.name==="project").value);
const installed=new WeakSet();
const nativeType="AmiaomiaoStudioMedia";
const native=n=>n.type===nativeType;
async function mount(n){
 const root=n.u16?.root;
 if(!root||installed.has(root))return;
 const row=root.querySelector(".am19choices");
 if(!row)return;
 installed.add(root);
 const {validate}=await order;
 const text=document.createElement("button");
 text.className="am19choice";
 text.textContent="文生视频";
 text.dataset.mode="text";
 row.style.gridTemplateColumns="repeat(3,minmax(0,1fr))";
 row.prepend(text);
 const facts=document.createElement("span");
 facts.style.cssText="font-size:12px;color:#89dfd0;overflow-wrap:anywhere;flex:1 1 175px";
 root.querySelector(".am19foot").append(facts);
 const guide=root.querySelector(".am19guide");
 const footer=root.querySelector(".am19foot");
 footer.style.flexWrap="wrap";
 const editor=document.createElement("select");
 editor.setAttribute("aria-label","分项编辑");
 editor.style.cssText="background:#171e28;color:#dae4ee;border:1px solid #343d4d;border-radius:7px;padding:5px";
 ["分项编辑…","图片 · 独立缩放","视频 · 裁剪与帧率","音频 · 区间与音量"].forEach(s=>editor.add(new Option(s)));
 editor.onchange=()=>{const i=editor.selectedIndex;editor.selectedIndex=0;if(i)n.u16.edit(i-1)};
 footer.prepend(editor);
 let revision=0;
 const sync=async()=>{
  const current=++revision;
  const d=media(n),off=native(n)?n.widgets.find(w=>w.name==="text_only").value:!!n.properties.studioText;
  for(const b of row.querySelectorAll("[data-mode]")){
   b.setAttribute("aria-pressed",String(b.dataset.mode===(off?"text":d.mode)));
  }
  const sequence=root.querySelector(".studio-sequence");
  if(sequence)sequence.hidden=off||d.mode!=="all"||sequence.querySelectorAll('[role="listitem"]').length<2;
  if(off)guide.textContent="可继续整理素材，文生模式不送入参考";
  else guide.textContent=d.mode==="first"?"点击图片选择首帧，其他素材不参与生成":"上场顺序自动接入文本与素材编码";
  try{
   if(!off&&d.mode==="all"){
    const pending=["video","audio"].flatMap(kind=>d[kind].filter(e=>!e.skip&&!e.v2seconds&&!e.duration).map(e=>({kind,e})));
    if(pending.length){
     facts.textContent="正在核对参考时长…";
     for(const {kind,e} of pending){
      if(current!==revision)return;
      e.v2seconds=(await probe(e,kind)).duration;
     }
    }
   }
   if(current!==revision)return;
   const p=plan(d,off,validate);
   facts.style.color="#89dfd0";
   facts.textContent=p.summary;
   facts.title=p.items.map((x,i)=>(i+1)+" · "+x.name).join("\n")+"\n图片按约 1 MP 桶、视频按 12.5 FPS 估算，不含正文，最终以编码结果为准";
  }catch(e){if(current!==revision)return;facts.style.color="#ffc078";facts.textContent=e.message}
 };
 row.addEventListener("click",e=>{
  const b=e.target.closest("[data-mode]");
  if(!b)return;
  n.properties.studioText=b===text;
  if(b===text&&media(n).mode==="first")row.querySelector('[data-mode="all"]').click();
  n.properties.studioText=b===text;
  if(native(n))n.widgets.find(w=>w.name==="text_only").value=b===text;
  n.graph?.change?.();queueMicrotask(sync);
 },true);
 root.tabIndex=0;
 root.addEventListener("paste",e=>{
  if(e.target.closest("input,textarea,[contenteditable=true]")||!e.clipboardData.files.length)return;
  e.stopPropagation();e.preventDefault();
  root.dispatchEvent(new DragEvent("drop",{dataTransfer:e.clipboardData,bubbles:false}));
 },true);
 let last="";
 const timer=setInterval(()=>{
  if(!n.graph||n.u16?.root!==root){clearInterval(timer);installed.delete(root);return}
  const value=n.widgets.find(w=>w.name==="project").value+!!n.properties.studioText;
  if(value!==last){last=value;sync()}
 },350);
 sync();
}
app.registerExtension({
 name:"Amiaomiao.Studio.P1",
 beforeRegisterNodeDef(cls,data){
  if(data.name!==nativeType)return;
  bindStudioLibrary(cls);
  const created=cls.prototype.onNodeCreated;
  cls.prototype.onNodeCreated=function(...args){
   this.properties.amHub19=true;
   const flag=this.widgets.find(w=>w.name==="text_only");
   flag.hidden=true;flag.options={...flag.options,hidden:true};flag.computeSize=()=>[0,-4];
   const result=created.apply(this,args);
   setTimeout(()=>mount(this),100);
   return result;
  };
 },
 loadedGraphNode(n){if(native(n))setTimeout(()=>mount(n),50)},
 afterConfigureGraph(){for(const n of app.graph._nodes||[])if(native(n))setTimeout(()=>mount(n),100)}
});

for(const css of ['ui/mia-h3.css','ui/magi-studio.css','ui/toolbox-controls.css','refs/ui_theme.css','refs/refs.css','long_video/ref_loader.css']){
 const link=document.createElement('link');
 link.href=new URL(css,import.meta.url).href;
 link.rel='stylesheet';
 document.head.append(link);
}
