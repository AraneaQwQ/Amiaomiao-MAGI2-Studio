// Keep H3 local positions independent of the mixed prompt sequence.
export function reorder(before,after,global){
 const existing=new Set(before),kept=after.filter(id=>existing.has(id));
 const result=[];
 for(const id of global){
  if(!existing.has(id))result.push(id);
  else if(after.includes(id))result.push(kept.shift());
 }
 return result.concat(after.filter(id=>!existing.has(id)));
}
export function validate(d,alias){
 const labels=new Set();
 for(const [k,max] of Object.entries({image:50,video:10,audio:10})){
  let count=0,total=0;
  for(const e of d[k]){
   const name=alias(e);
   if(!name||/[{}@,，\n]/.test(name)||labels.has(name))throw Error("别名重复或无效 "+name);
   labels.add(name);
   if(e.skip)continue;
   if(++count>max)throw Error(k+" 数量超限");
   if(k==="image")continue;
   const rest=e.v2seconds==null?Infinity:e.v2seconds-(+e.start||0);
   const sec=Math.min(rest,+e.duration||Infinity);
   if(!Number.isFinite(sec))continue;
   total+=sec;
   if(sec<1.999||sec>30.001||total>60.001)throw Error("单段 2–30 秒，同类不超过 60 秒");
  }
 }
}
