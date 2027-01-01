"""Studio wire adapter. No model loading or modifications to native kernels."""
import hashlib
import os
import subprocess
import uuid

from .nodes import MAGI2W4A8EncodeReferences


from .studio_library.library import Media


def video_file(item, directory):
    import imageio_ffmpeg
    frames = item["frames"]
    count, height, width, channels = frames.shape
    if channels != 3 or not count or str(frames.dtype) != "uint8":
        raise ValueError("参考视频需要 RGB8 帧")
    data = memoryview(frames).cast("B")
    key = hashlib.sha256(str((frames.shape, item["fps"])).encode())
    key.update(data)
    dest = directory / ("studio_" + key.hexdigest() + ".mp4")
    if dest.is_file():
        return str(dest)
    temp = directory / (uuid.uuid4().hex + ".mp4")
    try:
        subprocess.run([
            imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}",
            "-r", str(float(item["fps"])), "-i", "pipe:0", "-an",
            "-c:v", "libx264rgb", "-crf", "0", "-preset", "ultrafast",
            "-threads", "2", str(temp)
        ], input=data, timeout=180, check=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        os.replace(temp, dest)
    finally:
        temp.unlink(missing_ok=True)
    return str(dest)


class StudioMedia:
    CATEGORY = "Amiaomiao/MAGI2 Studio"
    FUNCTION = "load"
    RETURN_TYPES = ("MAGI2_REF_SPEC", "IMAGE", "AM2_REFS", "AM2_MODE")
    RETURN_NAMES = ("参考素材", "首帧", "素材信息", "生成模式")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "project": ("STRING", {"default": "", "multiline": True, "dynamicPrompts": False}),
            "text_only": ("BOOLEAN", {"default": False}),
        }}

    @classmethod
    def IS_CHANGED(cls, project, text_only=False):
        if text_only:
            return "text"
        return Media.IS_CHANGED(project)

    def load(self, project, text_only=False):
        if text_only:
            return None, None, (), "文生视频"
        refs, mode = Media().load(project)
        if not refs:
            raise ValueError("请启用参考素材或选择文生视频")
        import torch
        def image(item):
            return torch.from_numpy(item["image"]).unsqueeze(0).float().div_(255)
        if mode == "单图作为首帧":
            if len(refs) != 1 or refs[0]["kind"] != "image":
                raise ValueError("请指定一张首帧图片")
            return None, image(refs[0]), refs, mode
        from .backend.pipeline import build_reference_spec, _ref_temp_dir
        spec = None
        for item in refs:
            kind = item["kind"]
            if kind == "image":
                args = {"image": image(item)}
            elif kind == "video":
                args = {"video_path": video_file(item, _ref_temp_dir()), "audio": item.get("audio")}
            elif kind == "audio":
                args = {"audio": item["audio"]}
            else:
                raise ValueError("未知素材类型")
            spec = build_reference_spec(prev_refs=spec, include_video_audio=False, **args)
        return spec, None, refs, mode


class StudioEncode(MAGI2W4A8EncodeReferences):
    CATEGORY = StudioMedia.CATEGORY
    DESCRIPTION = "全能参考调用原生参考编码，首帧和文生模式直接旁路。"

    def encode(self, references, vae, audio_decoder, audio_stats_override=""):
        if references is None:
            return (None,)
        return super().encode(references, vae, audio_decoder, audio_stats_override)
