# Adapted from H3 Toolbox long_video/core/ref_media.py, GPL-3.0
import math
from typing import Optional

def clean_crop(value, index: int = 0) -> Optional[dict]:
    """Validate an optional normalized crop rectangle {x, y, w, h} in [0, 1].

    Returns None when omitted or covering the full frame so uncropped entries
    remain byte-identical to pre-crop entries.
    """
    if value is None or value == "":
        return None
    if not isinstance(value, dict):
        raise ValueError(f"media item {index} has invalid crop: expected object")
    vals = {}
    for key in ("x", "y", "w", "h"):
        raw = value.get(key)
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise ValueError(f"media item {index} has non-numeric crop.{key}: {raw!r}")
        num = float(raw)
        if not math.isfinite(num):
            raise ValueError(f"media item {index} has non-finite crop.{key}: {raw!r}")
        vals[key] = num
    x = max(0.0, min(1.0, vals["x"]))
    y = max(0.0, min(1.0, vals["y"]))
    w = max(0.0, min(1.0 - x, vals["w"]))
    h = max(0.0, min(1.0 - y, vals["h"]))
    if w <= 1e-6 or h <= 1e-6:
        raise ValueError(f"media item {index} has an empty crop rectangle")
    if x <= 1e-4 and y <= 1e-4 and w >= 1.0 - 1e-4 and h >= 1.0 - 1e-4:
        return None
    return {
        "x": round(x, 6),
        "y": round(y, 6),
        "w": round(w, 6),
        "h": round(h, 6),
    }

def crop_pixel_box(width: int, height: int, crop: Optional[dict]) -> Optional[tuple]:
    """Convert a normalized crop dict into a clamped PIL (left, top, right, bottom) box."""
    cleaned = clean_crop(crop)
    if cleaned is None:
        return None
    w_i, h_i = int(width), int(height)
    if w_i <= 0 or h_i <= 0:
        return None
    left = max(0, min(w_i - 1, int(round(cleaned["x"] * w_i))))
    top = max(0, min(h_i - 1, int(round(cleaned["y"] * h_i))))
    right = max(left + 1, min(w_i, int(round((cleaned["x"] + cleaned["w"]) * w_i))))
    bottom = max(top + 1, min(h_i, int(round((cleaned["y"] + cleaned["h"]) * h_i))))
    if left == 0 and top == 0 and right == w_i and bottom == h_i:
        return None
    return (left, top, right, bottom)
