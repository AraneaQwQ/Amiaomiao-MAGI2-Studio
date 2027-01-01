"""ComfyUI custom node for running unified W4A8 MAGI-2 (.safetensors) via low-VRAM NVMe streaming."""

from .nodes import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS

try:
    from .backend.advisor import register_routes as _register_advisor_routes

    _register_advisor_routes()

    from .backend.times import register_routes as _register_times_routes

    _register_times_routes()
except Exception:
    pass

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]

from .studio_media import StudioMedia, StudioEncode

NODE_CLASS_MAPPINGS = dict(NODE_CLASS_MAPPINGS, AmiaomiaoStudioMedia=StudioMedia,
                           AmiaomiaoStudioEncode=StudioEncode)
NODE_DISPLAY_NAME_MAPPINGS = dict(NODE_DISPLAY_NAME_MAPPINGS,
                                  AmiaomiaoStudioMedia="阿喵喵 · Studio 统一素材库",
                                  AmiaomiaoStudioEncode="阿喵喵 · 素材编码（自动旁路）")

from .studio_prompt import StudioPrompt, register as register_studio_prompt

NODE_CLASS_MAPPINGS["AmiaomiaoStudioPrompt"] = StudioPrompt
NODE_DISPLAY_NAME_MAPPINGS["AmiaomiaoStudioPrompt"] = "阿喵喵 · 参考提示词"
register_studio_prompt()

from .studio_controls import StudioCanvas, register as register_studio_controls
NODE_CLASS_MAPPINGS["AmiaomiaoStudioCanvas"] = StudioCanvas
NODE_DISPLAY_NAME_MAPPINGS["AmiaomiaoStudioCanvas"] = "阿喵喵 · 画面与生成控制"
register_studio_controls()

from .studio_vae import STUDIO_VAE_NODES

for _key, (_node, _title) in STUDIO_VAE_NODES.items():
    NODE_CLASS_MAPPINGS[_key] = _node
    NODE_DISPLAY_NAME_MAPPINGS[_key] = _title

from .studio_library.library import register as register_studio_library
register_studio_library()
