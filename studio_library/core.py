import json, re, math, subprocess
from pathlib import Path
import numpy as np
import torch
from PIL import Image, ImageOps
import folder_paths
from .crop import crop_pixel_box
from .ref_size import plan_reference

CATEGORY = "Amiaomiao/MAGI2"
REF = "AM2_REFS"
limits = dict(image=50, video=10, audio=10)
prefix = dict(image="图",video="视频",audio="音频")

def source(item):
    root = Path(folder_paths.get_input_directory()).resolve()
    raw = item.get("subfolder","") + "/" + item["filename"]
    if item.get("type","input") != "input" or ":" in raw or ".." in raw.replace("\\","/").split("/"):
        raise ValueError("只接受 input 中的参考素材")
    file = (root / item.get("subfolder","") / item["filename"]).resolve()
    if root not in file.parents or not file.is_file():
        raise ValueError("请重新上传素材 " + item["filename"])
    return file

def check(refs):
    seen = set()
    for x in refs:
        if x["name"] in seen or re.search(r"[{}@,\n，]",x["name"]):
            raise ValueError("别名重复或含特殊符号，请修改卡片名称 " + x["name"])
        seen.add(x["name"])
    for kind,n in limits.items():
        group = [x for x in refs if x["kind"]==kind]
        if len(group)>n or sum(x.get("seconds",0) for x in group)>60.001:
            raise ValueError(kind+" 超过数量或总时长限制")
    return tuple(refs)

def report(refs):
    return "\n".join(f"ref_{i}  @{x['name']} · {x['detail']} · ≈{x['tokens']} tokens" for i,x in enumerate(refs,1)) + "\n合计约 %d tokens（素材估算）"%sum(x["tokens"] for x in refs)

def compile_prompt(prompt,refs):
    for label in sorted(getattr(refs,'parked',()),key=len,reverse=True):
        prompt=prompt.replace('@{'+label+'}',label)
        prompt=re.sub(r'(?<![a-zA-Z0-9.])@'+re.escape(label)+r'(?![a-zA-Z0-9_])',lambda m:label,prompt)
    names = {x["name"]:"ref_"+str(i) for i,x in enumerate(refs,1)}
    for kind in ('image','video','audio'):
        count=0
        for i,x in enumerate(refs,1):
            if x["kind"]==kind:
                count+=1
                names.setdefault(kind.title()+str(count),"ref_"+str(i))
    def replace(m):
        name = m[1] or m[2]
        if name not in names:
            raise ValueError("找不到启用的参考卡片 @"+name)
        return " "+names[name]+" "
    options = "|".join(map(re.escape,sorted(names,key=len,reverse=True))) or "(?!)"
    out = re.sub(r"(?<![a-zA-Z0-9.])@(?:\{([^}]*)\}|("+options+r")(?![a-zA-Z0-9_])|(?=\w))",lambda m:replace(m) if m[1] or m[2] else replace_unknown(m),prompt)
    for n in re.findall(r"ref_(\d+)",out):
        if not 1<=int(n)<=len(refs):
            raise ValueError("参考编号越界 ref_"+n)
    return out.strip()

def replace_unknown(m):
    raise ValueError("未找到别名，请用 @{卡片名称} 引用 "+m.string[m.start():m.start()+18])

def tensor(a):
    return torch.from_numpy(a.copy()).float().div_(255).unsqueeze(0)

def decode(path,kind,item,mp,fps,keep,gain,budget):
    import av,imageio_ffmpeg
    if path.suffix.lower() not in ".mp4 .webm .mov .mkv .avi .wav .mp3 .m4a .aac .ogg .oga .flac .opus".split():
        raise ValueError("不支持此媒体格式")
    with av.open(str(path),options={"protocol_whitelist":"file"}) as c:
        v = c.streams.video[0] if kind=="video" and c.streams.video else None
        a = c.streams.audio[0] if c.streams.audio else None
        stream = v if kind=="video" else a
        if stream is None:
            raise ValueError("缺少 "+kind+" 轨道")
        total = float(stream.duration*stream.time_base) if stream.duration else (c.duration or 0)/1e6
        if v:
            size = plan_reference(v.width,v.height,mp,False)
            w,h = size["width"],size["height"]
    start = max(0,float(item.get("start",0)))
    seconds = min(total-start,float(item.get("duration") or total))
    if not 1.999<=seconds<=30.001:
        raise ValueError("请把单段参考裁到 2–30 秒")
    def read(args):
        cmd=[imageio_ffmpeg.get_ffmpeg_exe(),"-nostdin","-v","error","-protocol_whitelist","file","-ss",str(start),"-i",str(path),"-t",str(seconds),*args,"pipe:1"]
        return subprocess.run(cmd,stdout=subprocess.PIPE,check=True,timeout=100,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)).stdout
    data=dict(seconds=seconds,detail=f"{seconds:.2f}s",tokens=0)
    if v:
        if math.ceil(seconds*fps)*w*h*3>budget:
            raise ValueError("参考视频解码超出 1 GiB 预留，请缩小 MP 或裁短")
        raw=read(["-an","-vf",f"fps={fps},scale={w}:{h}:flags=lanczos","-pix_fmt","rgb24","-f","rawvideo"])
        frames=np.frombuffer(raw,np.uint8).reshape(-1,h,w,3)
        if not len(frames): raise ValueError("未读取到视频帧")
        data.update(frames=frames,fps=fps,detail=f"{w}×{h} · {seconds:.2f}s · {fps}fps",tokens=w*h//256*(1+math.ceil((len(frames)-1)/4)))
    if a and (not v or keep):
        raw=read(["-vn","-ar","44100","-ac","2","-f","f32le"])
        wave=torch.from_numpy(np.frombuffer(raw,np.float32).reshape(-1,2).T.copy()).mul_(gain).clamp_(-1,1)
        data["audio"]=dict(waveform=wave.unsqueeze(0),sample_rate=44100)
        data["tokens"]+=math.ceil(wave.shape[-1]/1024)
    return data

class Loader:
    CATEGORY=CATEGORY
    FUNCTION="load"
    @classmethod
    def INPUT_TYPES(cls):
        req={"media_files":("STRING",{"default":"[]","multiline":True,"dynamicPrompts":False}),"project_name":("STRING",{"default":"MAGI2"})}
        if cls.kind!="audio":
            req["target_megapixels"]=("FLOAT",{"default":0.45,"min":0.02,"max":2.0,"step":0.01})
        if cls.kind=="image":
            req.update(resampling_method=(["Lanczos","Bicubic","Bilinear","Nearest"],),upscale_small_images=("BOOLEAN",{"default":False}))
        if cls.kind=="video":
            req.update(fps=("FLOAT",{"default":12.5,"min":1,"max":25}),keep_audio=("BOOLEAN",{"default":True}))
        if cls.kind!="image":
            req["gain"]=("FLOAT",{"default":1,"min":0,"max":4,"step":0.05})
        req["select_index"]=("INT",{"default":1,"min":1,"max":limits[cls.kind]})
        return {"required":req,"optional":{"previous":(REF,)}}

    @classmethod
    def IS_CHANGED(cls,media_files,**kw):
        return str([(q.stat().st_size,q.stat().st_mtime_ns) for x in json.loads(media_files or "[]") if not x.get("skip") for q in [source(x)]])

    def load(self,media_files,project_name="",previous=(),target_megapixels=.45,resampling_method="Lanczos",upscale_small_images=False,fps=12.5,keep_audio=True,gain=1,select_index=1):
        refs=list(previous or ())
        local=[]
        budget=1024**3
        for item in json.loads(media_files or "[]"):
            if item.get("skip"): continue
            path=source(item)
            x=dict(kind=self.kind,name=item.get("label","").strip() or path.stem)
            mp=float(item.get("mp") or target_megapixels)
            if not .02<=mp<=2:
                raise ValueError("素材卡片像素量超限")
            if self.kind=="image":
                with Image.open(path) as im:
                    if im.width*im.height>40000000: raise ValueError("原图超过 4000 万像素")
                    im=ImageOps.exif_transpose(im).convert("RGBA")
                    box=crop_pixel_box(*im.size,item.get("crop"))
                    if box: im=im.crop(box)
                    size=plan_reference(*im.size,mp,upscale_small_images)
                    w,h=size["width"],size["height"]
                    im=im.resize((w,h),Image.Resampling[resampling_method.upper()])
                    x.update(image=np.array(im.convert("RGB")),detail=f"{w}×{h}",tokens=w*h//256)
                    if len(local)+1==select_index: x["mask"]=1-torch.from_numpy(np.array(im.getchannel("A"))).float()[None]/255
            else:
                rate=float(item.get("fps",fps))
                level=float(item.get("gain",gain))
                sound=item.get("keep_audio",keep_audio)
                if not (1<=rate<=25 and 0<=level<=4 and isinstance(sound,bool)):
                    raise ValueError("请检查卡片帧率、原声和音量设置")
                x.update(decode(path,self.kind,item,mp,rate,sound and level>0,level,budget))
                if "frames" in x: budget-=x["frames"].nbytes
            refs.append(x)
            local.append(x)
            check(refs)
        if local and select_index>len(local): raise ValueError("输出序号超过启用卡片数量")
        selected=local[select_index-1] if local else {}
        if self.kind=="image":
            extra=(tensor(selected["image"]),selected["mask"]) if local else (None,None)
        elif self.kind=="video":
            extra=(tensor(selected["frames"][0]),tensor(selected["frames"][-1]),selected.get("audio")) if local else (None,)*3
        else: extra=(selected.get("audio"),)
        return (check(refs),*extra,report(refs))

class Images(Loader):
    kind="image"
    RETURN_TYPES=(REF,"IMAGE","MASK","STRING")
    RETURN_NAMES=("references","image","mask","report")
class Audio(Loader):
    kind="audio"
    RETURN_TYPES=(REF,"AUDIO","STRING")
    RETURN_NAMES=("references","audio","report")
class Video(Loader):
    kind="video"
    RETURN_TYPES=(REF,"IMAGE","IMAGE","AUDIO","STRING")
    RETURN_NAMES=("references","first","last","audio","report")

class Merge:
    CATEGORY=CATEGORY
    FUNCTION="merge"
    RETURN_TYPES=(REF,"STRING")
    RETURN_NAMES=("references","report")
    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"order":("STRING",{"default":"","placeholder":"可选，按别名排序，逗号分隔"})},"optional":{k:(REF,) for k in "abc"}}
    def merge(self,order="",a=(),b=(),c=()):
        refs=check((*a,*b,*c))
        pool={x["name"]:x for x in refs}
        out=[]
        for name in re.split("[,，]",order):
            if name.strip():
                if name.strip() not in pool: raise ValueError("无效或重复的排序名称 "+name)
                out.append(pool.pop(name.strip()))
        refs=tuple(out+list(pool.values()))
        return refs,report(refs)

class Prompt:
    CATEGORY=CATEGORY
    FUNCTION="build"
    RETURN_TYPES=(REF,"STRING","STRING")
    RETURN_NAMES=("references","prompt","report")
    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"references":(REF,),"prompt":("STRING",{"multiline":True,"dynamicPrompts":False,"placeholder":"使用 @{女主} 对应卡片名称"})}}
    def build(self,references,prompt):
        text=compile_prompt(prompt,references)
        info=report(references)
        return {"ui":{"am2_report":[info+"\n"+text]},"result":(references,text,info)}
