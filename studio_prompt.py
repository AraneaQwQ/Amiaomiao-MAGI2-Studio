"""Studio P2. The preview route and STRING output use the same formatter."""
import json
import math
import re
from collections import Counter
from .backend.prompt_format import maybe_render_enhancer_json

FIRST = "单图作为首帧"
TEXT = "文生视频"
ALL = "单图作为参考"
KINDS = {"image": "figure", "video": "video", "audio": "audio"}
NUMBER = re.compile(r"(image|figure|video|audio|ref)(\d+)", re.I)
RANGE = re.compile(r"(\d+(?:\.\d+)?)\s*(?:s|秒)?\s*[-–—~至]\s*(\d+(?:\.\d+)?)\s*(?:s|秒)?", re.I)


def timeline(data, seconds, warnings):
    for key in ("shot_timeline", "audio_event_timeline"):
        if key not in data:
            continue
        rows = data[key]
        if not isinstance(rows, list):
            warnings.append(key + " 应为数组")
            continue
        last = 0
        for i, row in enumerate(rows, 1):
            mark = f"{key} 第{i}段"
            match = RANGE.fullmatch(str(row.get("time", "")).strip()) if isinstance(row, dict) else None
            if not match:
                warnings.append(mark + " 时间应为 0-2")
                continue
            start, end = map(float, match.groups())
            if start >= end:
                warnings.append(mark + " 起止时间无效")
            if seconds and end > seconds + 0.001:
                warnings.append(mark + " 超过成片时长")
            if key == "shot_timeline" and start < last - 0.001:
                warnings.append(mark + " 与前一镜头重叠或顺序有误")
            last = end


def compile_prompt(prompt, refs, mode, seconds=0):
    if mode not in (TEXT, FIRST, ALL):
        raise ValueError("请从同一个 Studio 素材库连接模式与素材信息")
    if not isinstance(prompt, str) or not prompt.strip():
        raise ValueError("请输入提示词")
    if len(prompt) > 200000 or len(refs) > 70:
        raise ValueError("正文或素材数量超限")
    if not isinstance(refs, (list, tuple)):
        raise ValueError("素材信息无效")
    if mode == FIRST and (len(refs) != 1 or refs[0]["kind"] != "image"):
        raise ValueError("请先选择首帧图片")
    if mode == TEXT and refs:
        raise ValueError("文生模式与参考素材不一致")
    warnings, aliases, slots, counts = [], {}, {}, Counter()
    for i, item in enumerate(refs, 1):
        kind, name = item["kind"], item["name"]
        if kind not in KINDS or not name or len(name) > 512 or name in aliases:
            raise ValueError("素材名称重复或无效，请检查别名")
        counts[kind] += 1
        tag = f"{KINDS[kind]}_{counts[kind]}"
        if NUMBER.fullmatch(name):
            warnings.append("别名与编号同名，优先按别名解析 " + name)
        aliases[name] = tag
        slots[tag] = tag
        slots[f"ref_{i}"] = f"ref_{i}"
    if mode == ALL and not aliases:
        raise ValueError("全能参考没有上场素材")
    if prompt.lstrip().startswith("{"):
        try:
            obj = json.loads(prompt)
        except json.JSONDecodeError as exc:
            raise ValueError(f"JSON 第 {exc.lineno} 行第 {exc.colno} 列格式错误") from exc
        timeline(obj, seconds, warnings)
        prompt, rendered = maybe_render_enhancer_json(prompt)
        if not rendered:
            raise ValueError("JSON 需要 global_caption 和 shot_timeline 等 MAGI2 字段")
    else:
        times = [{"time": m.group()} for line in prompt.splitlines()
                 if (m := RANGE.match(line.lstrip(" [【")))]
        timeline({"shot_timeline": times}, seconds, warnings)
    options = "|".join(re.escape(n) for n in sorted(aliases, key=len, reverse=True)) or "(?!)"
    pattern = re.compile(r"(?<![a-zA-Z0-9.@])@(?:\{([^}\n]*)\}|(" + options +
                         r")(?![a-zA-Z0-9_])|((?:image|figure|video|audio|ref)\d+)(?![a-zA-Z0-9_])|(\w+))", re.I)
    def resolve(m):
        name = next(v for v in m.groups() if v is not None)
        token = aliases.get(name)
        number = NUMBER.fullmatch(name)
        if token is None and number and m[1] is None:
            kind = number[1].lower()
            token = slots.get(("figure" if kind == "image" else kind) + "_" + number[2])
        if mode != ALL:
            warnings.append("当前模式不使用参考编号，引用仅转为文字")
            return "首帧" if mode == FIRST and token else ("主体" if number else name)
        if not token:
            raise ValueError("引用失效或已撤场 " + m[0])
        return token

    if not prompt.strip():
        raise ValueError("JSON 没有有效内容")
    if "@{" in re.sub(r"@\{[^}\n]+\}", "", prompt):
        raise ValueError("请补全素材别名")
    result = pattern.sub(resolve, prompt)
    for tag in re.findall(r"(?<![a-zA-Z0-9_])(?:ref|figure|video|audio)_\d+(?![a-zA-Z0-9_])", result):
        if tag not in slots:
            raise ValueError("参考编号越界 " + tag)
    return {"text": result, "warnings": list(dict.fromkeys(warnings))}


class StudioPrompt:
    CATEGORY = "Amiaomiao/MAGI2 Studio"
    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("提示词",)
    FUNCTION = "build"

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"references": ("AM2_REFS",), "mode": ("AM2_MODE",),
                             "prompt": ("STRING", {"default": "", "multiline": True, "dynamicPrompts": False})}}

    def build(self, references, mode, prompt):
        value = compile_prompt(prompt, references, mode)["text"]
        return {"ui": {"studio_text": [value]}, "result": (value,)}


def register():
    from server import PromptServer
    from aiohttp import web

    @PromptServer.instance.routes.post("/amiaomiao/studio/preview")
    async def preview(request):
        if request.content_type != "application/json":
            raise web.HTTPUnsupportedMediaType()
        try:
            data = await request.json()
            seconds = float(data.get("seconds") or 0)
            if not math.isfinite(seconds):
                raise ValueError("时长无效")
            return web.json_response(compile_prompt(data["prompt"], data["refs"], data["mode"], seconds))
        except (TypeError, KeyError, AttributeError, RecursionError, ValueError) as exc:
            return web.json_response({"error": str(exc)[:240]}, status=400)
