import {ratioGlyph,RATIO_HINTS} from "./toolbox-controls.js";
import {app} from "../../../scripts/app.js";
import {api} from "../../../scripts/api.js";
import {addPanel} from "../long_video/dom_panel.js";
const prefix="AmiaomiaoMAGI2WF";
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
function monitor(n,root,signal,refresh){
 let frame;
 const inside=root.firstElementChild;
 const size=()=>{
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
   if(!n.graph||n.flags?.collapsed||!inside.offsetHeight)return;
   const h=Math.ceil(n.computeSize()[1]);
   if(h>100&&h<2100&&Math.abs(n.size[1]-h)>1)n.setSize([n.size[0],h])
  })
 };
 const ro=new ResizeObserver(size);ro.observe(inside);
 const timer=setInterval(()=>{if(n.graph&&!n.flags?.collapsed)refresh()},550);
 signal.addEventListener("abort",()=>{clearInterval(timer);ro.disconnect();cancelAnimationFrame(frame)},{once:true});
 refresh();size()
}
export function view(n,name,build){
 const root=el(null,"div","mxStudio"),box=el(root,"div","mxBody"),check=[];
 const h=()=>box.offsetHeight?box.offsetHeight+24:150;
 const {widget:dom,signal}=addPanel(n,name,root,h);
 dom.options.getMaxHeight=()=>box.offsetHeight?h():undefined;
 const get=k=>v(n,k),linked=k=>n.inputs?.some(i=>i.name===k&&i.link!=null);
 const hide=(...keys)=>keys.forEach(k=>{
  const w=widget(n,k);if(!w)return;
  w.options={...w.options,hidden:true};w.hidden=true;w.computeSize=()=>[0,-4]
 });
 const refresh=()=>{for(const f of check)f()};
 const change=(values,meta={})=>{
  if(Object.keys(values).some(linked))return;
  const g=n.graph;g?.beforeChange?.();
  try{
   Object.assign(n.properties,meta);
   for(const [k,x] of Object.entries(values)){
    const w=widget(n,k);if(w&&w.value!==x){w.value=x;w.callback?.(x,app.canvas,n)}
   }
  }finally{g?.afterChange?.();g?.change?.();n.setDirtyCanvas(true,true);refresh()}
 };
 function select(p,label,items,read,write,lock=()=>false){
  const e=el(p,"select");e.setAttribute("aria-label",label);options(e,items);
  e.onchange=()=>{write(e.value);refresh()};
  check.push(()=>{const x=String(read());if(e.value!==x)e.value=x;e.disabled=lock()});
  return e
 }
 function toggle(p,k,label){
  hide(k);
  const b=button(p,label,()=>change({[k]:!get(k)}),"mxSwitch");b.setAttribute("role","switch");
  check.push(()=>{b.disabled=linked(k);b.setAttribute("aria-checked",String(!!get(k)))})
 }
 function field(p,k,label){
  const w=widget(n,k);if(!w)return;hide(k);
  if(typeof get(k)==="boolean")return toggle(p,k,label);
  const row=el(p,"div","mxField");el(row,"span","",label);
  if(Array.isArray(w.options?.values)){
   let sig="";
   const e=select(row,label,[],()=>get(k),x=>change({[k]:w.options.values.find(y=>String(y)===x)}),()=>linked(k));
   const sync=check.pop();
   check.push(()=>{
    const a=w.options.values,s=JSON.stringify(a);
    if(sig!==s){sig=s;options(e,a.map(x=>[x,({auto:"自动选择",fixed:"固定",randomize:"随机",increment:"递增",decrement:"递减"})[x]||x]))}
    sync();e.title=String(get(k))
   })
  }else numeric(row,k,label,w.options?.min??0,Math.min(w.options?.max??Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER),k==="tile_size"?16:1)
 }
 function numeric(p,k,label,min,max,step,read=()=>get(k),write=x=>change({[k]:x}),lock=()=>linked(k)){
  const e=el(p,"input");Object.assign(e,{type:"number",min,max,step});e.setAttribute("aria-label",label);
  const set=x=>{if(Number.isFinite(x))write(clamp(+(Math.round(x/step)*step).toFixed(6),min,max));e.value=read()};
  e.onchange=()=>set(e.valueAsNumber);
  e.onkeydown=ev=>{if(ev.key==="Enter")e.blur();if(ev.key==="Escape"){e.value=read();e.blur()}};
  check.push(()=>{e.disabled=lock();if(document.activeElement!==e&&e.value!==String(read()))e.value=read()});
  return {e,set}
 }
 function slider(p,k,label,unit,min,max,step,presets,read=()=>get(k),write=x=>change({[k]:x}),lock=()=>linked(k)){
  const row=el(p,"div","mxAdjust");el(row,"span","",label);
  const r=el(row,"input");Object.assign(r,{type:"range",min,max,step});r.setAttribute("aria-label",label+"滑块");
  const wrap=el(row,"div","mxValue");
  const {e,set}=numeric(wrap,k,label,min,max,step,read,write,lock);
  el(wrap,"small","",unit);
  const menu=select(row,label+"预设",[["","预设"],...presets.map(x=>Array.isArray(x)?x:[x,x+" "+unit])],()=>"",x=>{if(x){if(k==="mp")write(+x);else set(+x)}},lock);
  let dragging=false;
  const seconds=k==="seconds",steps=k==="steps",timed=seconds||k==="fps"||steps;
  const marks=[];
  if(timed){
   row.classList.add("mxTimed");if(steps)r.max=24;
   r.min=seconds ? 0.5 : 1;r.step=seconds ? 0.5 : 1;
   const track=el(row,"div","mxTrack");track.append(r);
   const scale=el(track,"div","mxScale");
   const position=value=>(value-Number(r.min))/(Number(r.max)-Number(r.min))*100+"%";
   if(seconds)for(let i=1;i<=30;i++)el(scale,"i",i%5?"minor":"major").style.left=position(i);
   for(const value of seconds?[5,10,15,20,25,30]:steps?[6,8,10,16,24]:[12.5,20,24,25,30]){
    const mark=button(scale,String(value),()=>{dragging=false;set(value);refresh()},"mxTick");
    mark.style.left=position(value);
    mark.setAttribute("aria-label",label+" "+value+" "+unit);
    if(k==="fps"&&value===24)mark.classList.add("leftTick");
    if(k==="fps"&&value===25)mark.classList.add("rightTick");
    marks.push([mark,value])
   }
  }
  const paint=()=>{
   const value=dragging?+r.value:+read();
   r.style.setProperty("--fill",(100*(+r.value-Number(r.min))/(+r.max-Number(r.min)))+"%");
   if(timed){
    r.setAttribute("aria-valuetext",value+" "+unit);
    for(const [mark,num] of marks){
     mark.disabled=r.disabled;mark.setAttribute("aria-pressed",String(value===num))
    }
   }
  };
  r.oninput=()=>{dragging=true;e.value=r.value;paint()};
  r.onchange=()=>{dragging=false;set(+r.value);refresh()};
  r.onpointercancel=()=>{dragging=false;refresh()};
  check.push(()=>{r.disabled=menu.disabled=lock();if(dragging){e.value=r.value;return}r.value=read();paint()});return {r,e,paint,get preview(){return dragging?+r.value:null}}
 }
 build({n,box,get,linked,check,change,hide,field,slider,select,numeric,toggle,signal,refresh});
 monitor(n,root,signal,refresh);n.t17=root;return {root,refresh}
}
