"""P4: route lightweight codec choices. Native MAGI-2 owns weights and cleanup."""
from dataclasses import dataclass
from .nodes import MAGI2Sampler, MAGI2Decode
from .backend.paths import choices_for, resolve_asset, find_magi2_code_dir
from .studio_controls import StudioCanvas
from .studio_media import StudioEncode

CONFIG = "AM2_STUDIO_VAE"


@dataclass(frozen=True)
class CodecNames:
    encoder: str
    decoder: str
    audio: str


class StudioVAELoader:
    CATEGORY = StudioCanvas.CATEGORY
    DESCRIPTION = "统一选择视频编码、视频解码和音频模型。各阶段按需加载，不常驻显存。"
    FUNCTION = "configure"
    RETURN_TYPES = (CONFIG,)
    RETURN_NAMES = ("VAE 配置",)

    @classmethod
    def INPUT_TYPES(cls):
        def option(kind, preferred):
            names = list(choices_for(kind))
            if preferred not in names:
                preferred = names[0] if names else preferred
            return (names or [preferred], {"default": preferred})
        return {"required": {
            "视频编码": option("vae", "Wan2.2_VAE.pth"),
            "视频解码": option("video_decoder", "turbo_vae"),
            "音频模型": option("audio_decoder", "ear_vae.pyt"),
        }}

    def configure(self, 视频编码, 视频解码, 音频模型):
        return (CodecNames(视频编码, 视频解码, 音频模型),)


def routed(spec, *remove):
    for group in ("required", "optional"):
        for key in remove:
            spec.get(group, {}).pop(key, None)
    spec["required"]["vae_config"] = (CONFIG, {"tooltip": "连接阿喵喵 VAE 加载器"})
    return spec


class StudioFrame(StudioCanvas):
    @classmethod
    def INPUT_TYPES(cls):
        return routed(super().INPUT_TYPES(), "vae", "vae_name")

    def create(self, vae_config, guide_audio=None, **inputs):
        latent, = super().create(vae_name=vae_config.encoder, **inputs)
        if guide_audio is not None:
            from .backend.pipeline import encode_guide_audio
            ear = resolve_asset("audio_decoder", vae_config.audio)
            latent["guide_audio"] = encode_guide_audio(guide_audio, ear, find_magi2_code_dir())
        return (latent,)


class StudioReferences(StudioEncode):
    @classmethod
    def INPUT_TYPES(cls):
        return routed(super().INPUT_TYPES(), "vae", "audio_decoder")

    def encode(self, references, vae_config, audio_stats_override=""):
        return super().encode(references, vae_config.encoder, vae_config.audio, audio_stats_override)


class _GrowSampler(MAGI2Sampler):
    # One delegate per execution. Never mutate shared or upstream class state.
    def __init__(self, encoder):
        self.encoder = encoder

    def _vae_path(self):
        return resolve_asset("vae", self.encoder)


class StudioSampler(MAGI2Sampler):
    CATEGORY = StudioCanvas.CATEGORY

    @classmethod
    def INPUT_TYPES(cls):
        return routed(super().INPUT_TYPES())

    def sample(self, vae_config, **inputs):
        return _GrowSampler(vae_config.encoder).sample(**inputs)


class StudioDecode(MAGI2Decode):
    CATEGORY = StudioCanvas.CATEGORY
    DESCRIPTION = "原片和精修共用同一组视频与音频解码配置。"

    @classmethod
    def INPUT_TYPES(cls):
        return routed(super().INPUT_TYPES(), "vae", "video_decoder", "audio_decoder")

    def decode(self, vae_config, **inputs):
        return super().decode(video_decoder=vae_config.decoder, audio_decoder=vae_config.audio, **inputs)


STUDIO_VAE_NODES = {
    "AmiaomiaoStudioVAELoader": (StudioVAELoader, "阿喵喵 · VAE 加载器"),
    "AmiaomiaoStudioFrame": (StudioFrame, "阿喵喵 · 画面设置（统一 VAE）"),
    "AmiaomiaoStudioReferences": (StudioReferences, "阿喵喵 · 素材编码（统一 VAE）"),
    "AmiaomiaoStudioSampler": (StudioSampler, "阿喵喵 · 采样设置（统一 VAE）"),
    "AmiaomiaoStudioDecode": (StudioDecode, "阿喵喵 · 解码（统一 VAE）"),
}
