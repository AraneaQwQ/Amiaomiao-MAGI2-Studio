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
    warnings, marks = [], []
    original = prompt if isinstance(prompt, str) else ""
    prompt = original
    def finish(text):
        return {"text": text, "warnings": list(dict.fromkeys(warnings)), "marks": marks}

    if not prompt.strip():
        warnings.append("提示词为空")
        return finish(prompt)
    if not isinstance(refs, (list, tuple)):
        warnings.append("素材信息不可用，保留原文")
        return finish(prompt)
    if len(prompt) > 200000 or len(refs) > 70:
        warnings.append("超出预览范围，保留原文")
        return finish(prompt)
    if mode not in (TEXT, FIRST, ALL):
        warnings.append("无法识别生成模式，保留原文")
        return finish(prompt)
    if mode == ALL and not refs:
        warnings.append("没有上场素材")
    if mode == FIRST and len(refs) != 1:
        warnings.append("请检查首帧选择")
    aliases, slots, counts = {}, {}, Counter()
    for i, item in enumerate(refs, 1):
        kind = item.get("kind") if isinstance(item, dict) else None
        if not isinstance(kind, str) or kind not in KINDS:
            warnings.append("素材类型不明，保留原文")
            return finish(prompt)
        name = item.get("name")
        counts[kind] += 1
        tag = f"{KINDS[kind]}_{counts[kind]}"
        slots[tag] = slots[f"ref_{i}"] = kind
        if not isinstance(name, str) or not name or len(name) > 512:
            warnings.append(f"第 {i} 个素材别名无效，请使用编号")
        elif name in aliases:
            aliases[name] = None
            warnings.append("别名重复，请使用编号 " + name)
        else:
            if NUMBER.fullmatch(name):
                warnings.append("别名与编号同名，优先按别名解析 " + name)
            aliases[name] = tag
    if prompt.lstrip().startswith("{"):
        try:
            obj = json.loads(prompt)
            timeline(obj, seconds, warnings)
            rendered, ok = maybe_render_enhancer_json(prompt)
            if ok and rendered.strip():
                prompt = rendered
            else:
                warnings.append("未识别分镜结构，按普通文本处理")
        except (ValueError, TypeError, AttributeError, KeyError, RecursionError, OverflowError):
            warnings.append("JSON 格式有误，按普通文本处理")
    else:
        times = [{"time": m.group()} for line in prompt.splitlines()
                 if (m := RANGE.match(line.lstrip(" [【")))]
        timeline({"shot_timeline": times}, seconds, warnings)
    options = "|".join(re.escape(n) for n in sorted(aliases, key=len, reverse=True)) or "(?!)"
    pattern = re.compile(
        r"(?<![a-zA-Z0-9.@])@(?:\{(?P<brace>[^}\n]*)\}|(?P<alias>" + options +
        r")(?![a-zA-Z0-9_])|(?P<number>(?:image|figure|video|audio|ref)\d+)(?![a-zA-Z0-9_])|"
        r"(?P<partial>\{[^}@\n]*)|(?P<word>\w+))|"
        r"(?<![a-zA-Z0-9_@])(?P<raw>(?:ref|figure|video|audio)_\d+)(?![a-zA-Z0-9_])", re.I)

    def resolve(m, highlight=False):
        name = m[m.lastgroup]
        token = aliases.get(name)
        if m["raw"] is not None:
            token = name.lower()
        elif name not in aliases and m["brace"] is None and (number := NUMBER.fullmatch(name)):
            kind = number[1].lower()
            token = ("figure" if kind == "image" else kind) + "_" + number[2]
        valid = token in slots and mode != TEXT and (mode != FIRST or token == "figure_1")
        if highlight:
            marks.append([m.start(), m.end(), slots[token] if valid else "missing"])
        if not valid:
            warnings.append("引用未匹配，保留原文 " + m[0][:64])
            return m[0]
        return "首帧" if mode == FIRST else token

    # Highlight the editor source, never offsets in rendered Markdown.
    if original != prompt:
        for match in pattern.finditer(original):
            resolve(match, True)
    return finish(pattern.sub(lambda m: resolve(m, original == prompt), prompt))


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
