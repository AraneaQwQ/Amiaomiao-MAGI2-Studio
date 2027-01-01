import json, os, re, time, tempfile, threading, asyncio
from pathlib import Path
from .core import Images,Video,Audio,check,REF,limits as c_limit
import folder_paths
ROOT=Path(folder_paths.get_user_directory())/'Amiaomiao-Studio'/'projects'
kinds={'image':Images,'video':Video,'audio':Audio}
lock=threading.Lock()
def parse(d):
    if not isinstance(d,dict) or not re.fullmatch('[a-f0-9]{32}',str(d.get('id',''))):raise ValueError('无效的项目编号')
    if not isinstance(d.get('name'),str) or not 1<=len(d['name'].strip())<=72:raise ValueError('请填写项目名')
    if d.get('mode') not in ('first','all'):raise ValueError('无效模式')
    for k in kinds:
        if not isinstance(d[k],list) or len(d[k])>500:raise ValueError('素材数量超限')
        for x in d[k]:
            if not isinstance(x,dict) or not isinstance(x.get("filename"),str) or not x["filename"] or not isinstance(x.get("subfolder",""),str):
                raise ValueError("素材路径无效")
            path=x.get('subfolder','')+'/'+x['filename']
            if x.get('type','input')!='input' or ':' in path or '..' in path.replace(chr(92),'/').split('/'):raise ValueError('仅支持输入目录')
    order=d.get("order",[])
    if not isinstance(order,list) or not all(isinstance(x,str) for x in order):
        raise ValueError("引用顺序无效")
    if not isinstance(d.get("settings",{}),dict):
        raise ValueError("素材设置无效")
    return d
def active(d,k):
    if d['mode']=='all':return [x for x in d[k] if not x.get('skip')]
    if k!='image':return []
    return [dict(x,skip=False) for x in d[k] if x.get('subfolder','')+'/'+x['filename']==d.get('first')][:1]
class Refs(tuple):pass
class Media:
    CATEGORY='阿喵喵/MAGI2'
    FUNCTION='load'
    RETURN_TYPES=(REF,'AM2_MODE')
    RETURN_NAMES=('参考素材','生成模式')
    @classmethod
    def INPUT_TYPES(cls):return {'required':{'project':('STRING',{'multiline':True,'dynamicPrompts':False,'default':''})}}
    @classmethod
    def IS_CHANGED(cls,project):
        d=parse(json.loads(project))
        return project+str([c.IS_CHANGED(json.dumps(active(d,k))) for k,c in kinds.items()])
    def load(self,project):
        d=parse(json.loads(project))
        refs=[];off=set()
        for k,c in kinds.items():
            entries=active(d,k)
            if d['mode']=='first':
                if k=='image' and not entries:raise ValueError('请指定首帧图片')
                off.update((x.get('label') or Path(x['filename']).stem) for x in d[k])
            if len(entries)>c_limit[k]:
                raise ValueError(k+" 参考数量超限")
            opts=d.get('settings',{}).get(k,{})
            kw={a:opts[a] for a in ('target_megapixels','resampling_method','upscale_small_images','fps','gain','keep_audio') if a in opts}
            if not .02<=float(kw.get('target_megapixels',.45))<=2:raise ValueError('像素量超限')
            refs.extend(c().load(json.dumps(entries),**kw)[0])
        check(refs)
        rank={v:i for i,v in enumerate(d.get('order',[]))}
        out=Refs(sorted(refs,key=lambda x:rank.get(x['name'],len(rank))))
        out.parked=off-{x['name'] for x in refs}
        return out,('单图作为首帧' if d['mode']=='first' else '单图作为参考')
def save(d):
    parse(d)
    with lock:
        ROOT.mkdir(parents=True,exist_ok=True)
        f=ROOT/(d['id']+'.json')
        if f.is_symlink():raise ValueError('无效项目路径')
        old=json.loads(f.read_text('utf8')) if f.exists() else {}
        if old.get('revision',0)!=d.get('revision',0):raise ValueError('其他窗口已更新，请复制为新项目保留当前修改')
        meta=dict(revision=old.get('revision',0)+1,updated=int(time.time()*1000))
        raw=json.dumps(dict(d,**meta),ensure_ascii=False,allow_nan=False)
        if len(raw.encode())>3000000:raise ValueError('项目配置超过 3 MB')
        with tempfile.NamedTemporaryFile('w',dir=ROOT,encoding='utf8',delete=False) as tmp:
            tmp.write(raw);tmp.flush();os.fsync(tmp.fileno())
        os.replace(tmp.name,f)
        return meta
def read(pid):
    items=[]
    for f in ROOT.glob('*.json'):
        if f.is_symlink() or not re.fullmatch('[a-f0-9]{32}',f.stem):continue
        try:
            d=parse(json.loads(f.read_text('utf8')))
            if pid==d['id']:return d
            items.append(dict(id=d['id'],name=d['name'],revision=d['revision'],updated=d['updated'],counts=[len(d[k]) for k in kinds],cover=next(iter(d['image']),None)))
        except (ValueError,KeyError,TypeError,OSError):continue
    return None if pid else sorted(items,key=lambda x:-x['updated'])
def register():
    from server import PromptServer
    from aiohttp import web
    from PIL import Image
    from .core import source, plan_reference
    routes=PromptServer.instance.routes
    @routes.get('/amiaomiao/studio/library/unified')
    async def listing(req):
        return web.json_response(await asyncio.to_thread(read,req.query.get('id')),headers={'Cache-Control':'no-store'})
    @routes.post('/amiaomiao/studio/library/unified')
    async def update(req):
        if req.content_type!='application/json':raise web.HTTPUnsupportedMediaType()
        try:return web.json_response(await asyncio.to_thread(save,await req.json()))
        except (TypeError,ValueError,KeyError,OSError) as e:return web.json_response({'error':str(e)},status=409)

    @routes.get("/amiaomiao/studio/library/image_metadata")
    async def metadata(request):
        try:
            with Image.open(source(request.query)) as im:
                w,h=im.size
                if im.getexif().get(274,1) in (5,6,7,8): w,h=h,w
            return web.json_response(dict(width=w,height=h))
        except Exception:
            return web.json_response({"error":"无法读取参考图"},status=400)

    @routes.get("/amiaomiao/studio/library/ref_plan")
    async def plan(request):
        q=request.query
        try:
            return web.json_response(plan_reference(int(q["w"]),int(q["h"]),float(q["mp"]),q.get("upscale")=="1"))
        except ValueError as e:
            return web.json_response({"error":str(e)},status=400)
