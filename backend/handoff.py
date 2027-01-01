"""Refiner preflight. Never flush other models or force a CUDA sync."""
from . import advisor, kept_ram


def check_handoff(device, phase):
    import torch
    try:
        total, free = advisor._detect_ram()
    except (OSError, RuntimeError, ImportError):
        total = free = None
    known = bool(total and total > 0 and free is not None and 0 <= free <= total)
    held = kept_ram.held()
    released = 0
    if known and free < 12 and held:
        released = kept_ram.release_ep()
    gpu = None
    if device.type == "cuda":
        try:
            gpu = round(torch.cuda.mem_get_info(device)[0] / 2**30, 2)
        except (AttributeError, NotImplementedError):
            pass
    print(f"[MAGI2] Refiner {phase}: free RAM before={free if known else 'unknown'} GiB, "
          f"free VRAM={gpu if gpu is not None else 'unknown'} GiB, "
          f"retained={held / 2**30:.2f} GiB, dropped EP references={released / 2**30:.2f} GiB",
          flush=True)
    return released
