import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test("advisor preserves fixed budget and window",()=>{
 const source=readFileSync(new URL("../web/magi2_advisor.js",import.meta.url),"utf8");
 const fn=source.match(/function applyMemory\(n, rec\) \{[\s\S]*?\n\}/)[0];
 const apply=vm.runInNewContext("("+fn+")",{app:{graph:{}},setWidget(n,k,v){n.widgets.find(w=>w.name===k).value=v}});
 const n={widgets:Object.entries({ram_gb:24,prefetch_window:8,vram_preset:"Auto",vram_cache_gb:0}).map(([name,value])=>({name,value}))};
 const rec={ram_gb:64,vram_preset:"Manual",vram_cache_gb:6};
 assert.equal(apply(n,rec),true);
 assert.deepEqual(n.widgets.map(w=>w.value),[24,8,"Manual",6]);
 n.inputs=[{name:"vram_cache_gb",link:1}];
 assert.equal(apply(n,{...rec,vram_cache_gb:10}),false);
 assert.equal(n.widgets[3].value,6);
});
