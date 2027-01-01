export const KIND_NAMES={image:"图片",video:"视频",audio:"音频"};
export const PROMPT_TEMPLATES={basic:["主体","场景","动作与变化"],shots:["参考与一致性","镜头一","镜头二","声音"]};
export function insertTemplate(value,a,b,kind){
 const text=(a&&value[a-1]!=="\n"?"\n":"")+PROMPT_TEMPLATES[kind].map((k,i)=>k+": "+(i?"":value.slice(a,b))).join("\n")+"\n";
 const pos=a+text.indexOf(": ")+2+b-a;
 return {text:value.slice(0,a)+text+value.slice(b),start:pos,end:pos};
}
export function triggerAt(value,pos,char){
 const m=value.slice(0,pos).match(/(?<![a-zA-Z0-9.])([@#])([^@#{}\s，。！？、]*)$/u);
 return m&&m[1]===char?{char,query:m[2],start:pos-m[0].length,end:pos}:null;
}
export const filterItems=(items,q)=>items.filter(x=>[x.name,x.display,x.kind,KIND_NAMES[x.kind]].some(v=>v.toLowerCase().includes(q.toLowerCase())));
const field=(n,k)=>n.widgets?.find(w=>w.name===k)?.value;
function upstream(n,key){
 const i=n.inputs?.findIndex(x=>x.name===key);
 return i>=0 && (!("graph" in n) || (n.graph && n.inputs[i].link!=null)) ? n.getInputNode?.(i) : null;
}
export function collect(node){
 const seen=new Set(),errors=[];
 function read(n){
  if(!n||n.mode===2)return [];
  if(seen.has(n)){errors.push("参考接线成环");return []}
  seen.add(n);
  try{
   const type=n.comfyClass||n.type;
   if(type==="AmiaomiaoMAGI2UnifiedMedia"){
    const d=JSON.parse(field(n,"project")||"{}"),items=[];
    for(const kind of ["image","video","audio"])for(const card of d[kind]||[]){
     if(d.mode==="first"?kind!=="image"||(card.subfolder||"")+"/"+card.filename!==d.first:card.skip)continue;
     const name=card.label?.trim()||card.filename.replace(/\.[^.]+$/,"");
     items.push({card,kind,name,label:"@{"+name+"}",id:n.id+":"+kind+":"+card.subfolder+"/"+card.filename});
    }
    const rank=new Map((d.order||[]).map((k,i)=>[k,i]));
    return items.sort((a,b)=>(rank.get(a.name)??Infinity)-(rank.get(b.name)??Infinity))
   }
   if(type==="AmiaomiaoMAGI2Merge"){
    const all=["a","b","c"].flatMap(k=>read(upstream(n,k))),sorted=[];
    for(const key of String(field(n,"order")||"").split(/[,，]/).map(x=>x.trim()).filter(Boolean)){
     const i=all.findIndex(x=>x.name===key);
     if(i<0)errors.push("排序名称失效或重复 "+key);
     else sorted.push(...all.splice(i,1));
    }
    return sorted.concat(all);
   }
   const kind={AmiaomiaoMAGI2Images:"image",AmiaomiaoMAGI2Video:"video",AmiaomiaoMAGI2Audio:"audio"}[type];
   if(!kind)return read(n.getInputNode?.(0));
   const list=read(upstream(n,"previous"));
   const cards=JSON.parse(field(n,"media_files")||"[]");
   for(const card of cards){
    if(card.skip)continue;
    const name=card.label?.trim()||card.filename.split(/[\\/]/).pop().replace(/\.[^.]+$/,"");
    if(/[{}@,\n，]/.test(name))errors.push("名称含特殊字符 "+name);
    list.push({card,kind,name,label:"@{"+name+"}",id:n.id+":"+card.subfolder+"/"+card.filename});
   }
   return list;
  }finally{seen.delete(n)}
 }
 const src=upstream(node,"references");
 let items=[];
 try{items=read(src)}catch{errors.push("参考卡片数据读取失败")}
 const names=new Set();
 items.forEach((x,i)=>{x.display="ref_"+(i+1);if(names.has(x.name))errors.push("重名 "+x.name);names.add(x.name)});
 return {title:src?"MAGI2 参考":"未接参考",doc:items,errors};
}
export function preview(text,items){
 const missing=new Set();
 const lookup=new Map(items.map(x=>[x.name,x]));
 for(const kind of ["image","video","audio"]){
  let i=0;
  for(const item of items)if(item.kind===kind){
   const k=kind[0].toUpperCase()+kind.slice(1)+String(++i);
   if(!lookup.has(k))lookup.set(k,item)
  }
 }
 const names=[...lookup.keys()].sort((a,b)=>b.length-a.length).map(x=>x.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&"));
 const regex=new RegExp("(?<![a-zA-Z0-9.])@(?:\\{([^}]*)\\}|("+(names.join("|")||"(?!)")+")(?![a-zA-Z0-9_])|[\\p{L}\\p{N}_]+)","gu");
 const result=text.replace(regex,(raw,a,b)=>{
  const item=lookup.get(a||b);
  if(!item){missing.add(raw);return raw}
  return " "+item.display+" ";
 }).trim();
 for(const m of result.matchAll(/ref_(\d+)/g))if(+m[1]<1||+m[1]>items.length)missing.add(m[0]);
 return {result,missing:[...missing]};
}