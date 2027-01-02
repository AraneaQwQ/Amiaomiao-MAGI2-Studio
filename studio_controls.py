"""Studio generation controls. Native inference and Refiner stay unchanged."""
import math
from .nodes import MAGI2EmptyLatent, _check_dimensions


class StudioCanvas(MAGI2EmptyLatent):
    CATEGORY = "Amiaomiao/MAGI2 Studio"
    DESCRIPTION = "原生帧率 12.5 / 25，其他帧率为实验。精修推荐 12.5 → 25，也可选 25 → 50 FPS。"

    @classmethod
    def INPUT_TYPES(cls):
        spec = super().INPUT_TYPES()
        spec["required"]["fps"] = ("FLOAT", {"default": 12.5, "min": 1., "max": 30., "step": .001})
        spec["required"]["seconds"] = ("FLOAT", {"default": 10., "min": .5, "max": 30., "step": .5})
        # Keep the serialized slot for existing workflows.
        spec["required"]["batch_size"] = ("INT", {"default": 1, "min": 1, "max": 1})
        return spec

    def create(self, width=640, height=352, seconds=5.0, fps=12.5, batch_size=1, *args, **kwargs):
        return super().create(width, height, seconds, fps, 1, *args, **kwargs)

    @classmethod
    def VALIDATE_INPUTS(cls, width=None, height=None, fps=None, seconds=None, batch_size=None):
        # Accept legacy API values; create() normalizes them before allocation.
        if fps is not None and not 1 <= float(fps) <= 30:
            return "帧率应为 1–30"
        if seconds is not None and not .5 <= float(seconds) <= 30:
            return "时长应为 0.5–30 秒"
        return _check_dimensions(width, height)


def forecast(q):
    from .backend import advisor, speed, refiner
    from .backend.native.sampling import latent_lengths, tail_frames
    w, h, steps = (int(q[k]) for k in ("width", "height", "steps"))
    sec, fps = float(q["seconds"]), float(q["fps"])
    valid = StudioCanvas.VALIDATE_INPUTS(w, h, fps, sec)
    if valid is not True or not 1 <= steps <= 32:
        raise ValueError("请检查尺寸、时长、帧率和步数")
    t, audio = latent_lengths(sec, fps, 4)
    frames = 1 + (t - 1) * 4 + tail_frames(fps)
    rw, rh = refiner.resolve_size(w, h, q["size"])
    refined = 1 + 8*(t-1) + tail_frames(2*fps) if fps in (12.5, 25) else None
    result = dict(frames=frames, duration=round(frames/fps, 3), video=t*(w//16)*(h//16),
                  audio=audio, rw=rw, rh=rh, refined=refined, refined_duration=round(refined/(2*fps), 3) if refined else None)
    model = q["model"]
    info = next((v for v in advisor._QUANT_INFO.values() if v["folder"] == model), None)
    if info and q["attention"] in speed.SQUARE and int(q["batch"]) == 1:
        ram = float(q["ram"]) or advisor.automatic_ram_gb()
        if not math.isfinite(ram) or not 0 <= ram <= 2048:
            raise ValueError("缓存参数无效")
        # Match the local 32 GiB advisor budget. No benchmarking or changes to the graph.
        est = speed.estimate(w, h, sec, fps, steps, q["attention"], model, info["size_gb"], 30.5, ram)
        result.update(vram=est["vram_needed_gb"], eta=est["seconds"], calibrated=est["measured"])
    return result


def register():
    import asyncio
    from aiohttp import web
    from server import PromptServer

    @PromptServer.instance.routes.get("/amiaomiao/studio/forecast")
    async def estimate(request):
        try:
            return web.json_response(await asyncio.to_thread(forecast, dict(request.query)))
        except (KeyError, ValueError, OverflowError, TypeError):
            return web.json_response({"error": "无法估算，请核对当前参数"}, status=400)
