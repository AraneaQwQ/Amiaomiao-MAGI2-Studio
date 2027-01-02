"""Offline CPU checks. No model weights, GPU or ComfyUI server required."""
import sys, types, json, tempfile
from pathlib import Path
from unittest.mock import patch
import torch
from safetensors.torch import save_file

root = Path(__file__).resolve().parents[1]
def test_refiner_offline():
    import subprocess
    subprocess.run([sys.executable, "-B", str(Path(__file__))], check=True)


if __name__ == "__main__":
    pkg = types.ModuleType("studio")
    pkg.__path__ = [str(root)]
    sys.modules["studio"] = pkg
    from studio.backend import refiner as r, pread_safetensors as io
    from studio.nodes import MAGI2Refiner as R
    from studio.studio_controls import forecast

    graph = json.loads((root / "examples/Studio.json").read_text("utf8"))
    old = next(n for n in graph["nodes"] if n["type"] == "MAGI2Refiner")
    schema = R.INPUT_TYPES()
    keys = list(schema["required"])[2:] + list(schema["optional"])
    keys.insert(4, "control_after_generate")
    assert dict(zip(keys, old["widgets_values"])) == old["widgets_values_named"]
    assert all(next(i for i in n["inputs"] if i["name"]=="fps")["link"] for n in graph["nodes"] if n["type"]=="CreateVideo")
    assert schema["optional"]["enabled"][1]["default"] is True
    assert r.NO_LORA in schema["required"]["one_step_lora"][0]
    for fps, count in [(12.5,202),(25,401)]:
        for size, shape in zip(r.SIZE_CHOICES, [(1920,1088),(1792,1024),(896,512),(2560,1440),(3840,2160)], strict=True):
            for w,h in [(896,512),(512,896)]:
                a = forecast(dict(width=w,height=h,steps=8,seconds=8,fps=fps,model="",size=size))
                assert (a["rw"],a["rh"]) == (shape if w>h else shape[::-1])
                assert a["refined"] == count and a["refined_duration"] == count/(2*fps)
    print("Legacy layout + 20 forecasts OK")
    with tempfile.TemporaryDirectory() as d:
        f = Path(d)/"small.safetensors"
        x = torch.arange(8).float()
        save_file({"x":x},str(f))
        with patch("safetensors.safe_open",side_effect=OSError("simulated mapping error")):
            assert torch.equal(io.load_tensors(f)["x"],x)
    print("Read fallback OK")
    assert len(r.plan_cuts(160,32,56,32*2**30,64*2**30,48)[0])>1
    cuts = r.plan_cuts(20,96,160,32*2**30,64*2**30,0,4)
    assert len(cuts[1])*len(cuts[2])>=4
    for spans in cuts:
        weights = r.blend_shares(spans,edge=0)
        total = torch.zeros(spans[-1][1])
        for (lo,hi),part in zip(spans,weights):
            total[lo:hi]+=part
        torch.testing.assert_close(total,torch.ones_like(total))
    print("Time / space overlap OK")
    for lora in (True,False):
        steps,cfg,shift,_ = r.settings(lora)
        assert (steps,cfg) == ((1,1) if lora else (5,2))
        words = torch.zeros(1,4)
        samples = dict(fps=25,video_lat=torch.zeros(1,48,3,4,4),audio_lat=object())
        with patch.object(r,"_run_tile_with_fallback",side_effect=lambda tile,*a,**kw:torch.zeros_like(tile)) as run:
            out = r.refine(samples,[words],([],{}),64,64,42,"cpu",steps=steps,guidance=cfg,shift=shift,negative=words,free_ram=32*2**30,free_vram=24*2**30)
            assert run.call_count == (1 if lora else 10)
            assert out["video_lat"].shape[-3:] == (5,4,4) and out["fps"]==50
            assert out["audio_lat"] is samples["audio_lat"]
    print("CPU scheduling with stubbed network OK")
