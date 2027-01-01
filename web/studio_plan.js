// Studio P1. Compile the existing H3-derived project into native API nodes.
const label=e=>e.label?.trim()||e.filename.replace(/\.[^.]+$/,"");
const path=e=>(e.subfolder||"")+"/"+e.filename;
function number(x,min,max,name){
 const n=Number(x);
 if(!Number.isFinite(n)||n<min||n>max)throw Error(name+" 超出范围 "+min+"–"+max);
 return n;
}
export function plan(d,text,validate){
 if(text)return {items:[],summary:"文生视频 · 素材保留，本次不参与"};
 const first=d.mode==="first";
 if(!first&&d.mode!=="all")throw Error("未知模式");
 const rank=new Map(d.order.map((s,i)=>[s,i]));
 const items=[];
 let pixels=0,seconds=0,sound=0;
 if(!first)validate(d,label);
 for(const kind of ["image","video","audio"]){
  for(const e of d[kind]){
   if(first?kind!=="image"||path(e)!==d.first:e.skip)continue;
   if(!e.filename||/[\\/]/.test(e.filename)||/[\\:\x00]|(^|\/)\.\.?(\/|$)|\/\/|[?*"<>\x01-\x1f|]/.test(path(e))||e.type&&e.type!=="input")throw Error("请重新导入素材");
   const opts=d.settings?.[kind]||{};
   const x={kind,e:{...e,skip:false},name:label(e),opts};
   if(kind!=="audio")x.mp=number(e.mp||opts.target_megapixels||.45,.02,2,"MP");
   if(kind==="image")pixels+=4096;
   else{
    x.start=number(e.start??0,0,999999,"入点");
    if(e.duration!=null)number(e.duration,0,30.001,"时长");
    const rest=e.v2seconds==null?Infinity:e.v2seconds-x.start;
    x.sec=number(Math.min(rest,+e.duration||Infinity),1.999,30.001,"请设置有效时长，单位秒");
    x.gain=number(e.gain??opts.gain??1,0,4,"音量");
    if(kind==="video"){
     x.fps=number(e.fps??opts.fps??12.5,1,25,"FPS");
     x.keep=(e.keep_audio??opts.keep_audio??true)&&e.has_audio!==false&&x.gain>0;
     seconds+=x.sec;
     if(x.keep)sound+=x.sec;
     if(Math.round(x.sec*x.fps)/x.fps<1.999||Math.round(x.sec*x.fps)/x.fps>30.001)throw Error("裁剪后帧数越界，请调整 FPS 或时长");
    }else sound+=x.sec;
   }
   items.push(x);
  }
 }
 if(first&&items.length!==1)throw Error("请点击一张图片指定首帧");
 if(!items.length)throw Error("请让素材上场或选择文生视频");
 items.sort((a,b)=>(rank.get(a.name)??Infinity)-(rank.get(b.name)??Infinity));
 if(seconds&&items.filter(x=>x.kind==="video").reduce((a,x)=>a+Math.round(x.sec*x.fps)/x.fps,0)>60.001)throw Error("按帧取整后视频超过 60 秒");
 const tokens=Math.round(pixels+items.filter(i=>i.kind==="video").reduce((n,i)=>n+1792*(1+Math.ceil((i.sec*12.5-1)/4)),0)+sound*44100/1024);
 return {items,first,tokens,summary:first?"首帧 · "+items[0].name+" · 跟随成片尺寸":items.length+" 项 · 参考 Token 粗估 "+tokens.toLocaleString()+(seconds?" · 视频编码 12.5 FPS":"")};
}
