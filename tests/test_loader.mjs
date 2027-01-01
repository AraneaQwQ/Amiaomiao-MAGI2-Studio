import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("loader stays expanded across model, preset and workflow changes", () => {
  const hooks = [];
  const app = { registerExtension: x => hooks.push(x) };
  for (const path of ["magi2_auto", "magi2_paths"]) {
    const js = readFileSync(new URL("../web/"+path+".js",import.meta.url),"utf8");
    vm.runInNewContext(js.replace(/^import .*$/m,""), { app });
  }
  const values = {model:"entropack_3.4b_sharded", vram_preset:"Auto (Detect GPU)",
    vram_cache_gb:7, experts_per_batch:64, token_chunk:1024, prefetch:true,
    fast_grouped_mm:true, direct_io:true, model_path_override:"", progressive_experts_dir:"Auto",
    progressive_bpw:"Auto",keep_in_ram:false,entropack_compute:"INT8 (Fast)",prefetch_window:-1};
  const widgets = Object.entries(values).map(([name,value])=>({name,value}));
  const n = {comfyClass:"MAGI2LoadModel",widgets,size:[380,130],
    computeSize:()=>[380,380],setSize(s){this.size=s}};
  for (const h of hooks) h.nodeCreated(n);
  const w = Object.fromEntries(widgets.map(x=>[x.name,x]));
  assert.equal(n.size[1],380);
  assert.equal(w.vram_cache_gb.disabled,true);
  assert.equal(w.prefetch_window.disabled,false);
  assert.equal(w.prefetch.disabled,true);
  assert.equal(w.direct_io.disabled,false);
  assert.equal(n.getExtraMenuOptions,undefined);
  n.size[1]=500;
  w.vram_preset.value="Manual";
  w.vram_preset.callback();
  assert.equal(w.vram_cache_gb.disabled,false);
  w.model.value="qtip_2bit_sharded";
  w.model.callback();
  assert.equal(w.prefetch_window.disabled,true);
  assert.equal(w.prefetch.disabled,false);
  w.model_path_override.value="magi2_lf_non_moe_w6a8.safetensors";
  n.onConfigure();
  assert.equal(w.progressive_experts_dir.disabled,false);
  assert.equal(n.size[1],500);
  assert.ok(widgets.every(x=>!x.hidden && !x.options?.hidden));
  assert.equal(w.prefetch_window.value,-1);
  assert.equal(w.vram_cache_gb.value,7);
});
