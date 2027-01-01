import {test} from "node:test";
import assert from "node:assert/strict";
import {cleanTrace, compare, phase, summarize, diagnostics} from "../web/p1.js";

const graph={
  1:{class_type:"MAGI2LoadModel",inputs:{model:"C:/secret/foo",path:"secret"}},
  2:{class_type:"AmiaomiaoStudioSampler",inputs:{model:["1",0],steps:8,attention_backend:"secret"}},
  3:{class_type:"AmiaomiaoStudioDecode",inputs:{samples:["2",0]}},
  4:{class_type:"CreateVideo",inputs:{images:["3",0]}},
  5:{class_type:"SaveVideo",inputs:{video:["4",0]}},
  6:{class_type:"MAGI2Refiner",inputs:{samples:["2",0]}},
  7:{class_type:"AmiaomiaoStudioDecode",inputs:{samples:["6",0]}},
  8:{class_type:"CreateVideo",inputs:{images:["7",0]}},
  9:{class_type:"SaveVideo",inputs:{video:["8",0]}}
};
test("both outputs, server times and privacy",()=>{
    assert.equal(phase(graph,5),"原片保存");
    assert.equal(phase(graph,9),"精修保存");
    const trace=cleanTrace({rows:[{seconds:1,secret:1}],totals:{token:"secret"},io:{returned:1024}});
    const record=summarize({status:"execution_success",local:"local",id:"2",pid:"secret",t:1000,end:4000,
        nodes:[[5,1100],[9,2500]],cached:[1],trace,wall:3},graph);
    assert.equal(record.stages[0].at,1.5);
    assert.equal(record.stages[1].at,3);
    assert.deepEqual(record.cached,["模型配置"]);
    assert.equal(record.queue,null);
    assert.equal(record.trace.totals.wait_ms,null);
    assert.ok(!JSON.stringify(record).includes("secret"));
    assert.match(compare(record,{...record,config:{...record.config,steps:10}}),/steps|步数/);
    assert.match(compare(record,record),/缺测/);
});
test("cancel, mismatched id and cache replay never borrow previous metrics",async()=>{
    const store=new Map();
    globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
    globalThis.document={createElement:()=>({style:{},addEventListener(){}})};
    const api={fetchApi:async()=>({json:async()=>({a:{prompt:[0,"a",graph,{create_time:900}]},b:{prompt:[0,"b",graph,{create_time:1100}]}})})};
    const panel=diagnostics(api,{id:2,widgets:[{name:"live_metrics",value:true}]},{insertBefore(){}});
    const emit=(type,detail)=>Object.fromEntries(panel.events)[type]({type,detail});
    emit("execution_start",{prompt_id:"a",timestamp:1000});
    emit("executing","2");
    emit("magi2-live-monitor",{node:2,prompt_id:"a",p1:{completed:2,steps:8,steady:10}});
    await emit("execution_interrupted",{prompt_id:"x",timestamp:1200});
    assert.equal(store.size,0);
    await emit("execution_interrupted",{prompt_id:"a",timestamp:1200});
    emit("execution_start",{prompt_id:"b",timestamp:1300});
    emit("execution_cached",{prompt_id:"b",nodes:["2"]});
    emit("magi2-live-monitor",{node:2,prompt_id:"a",p1:{completed:7}});
    await emit("execution_success",{prompt_id:"b",timestamp:1550});
    const [b,a]=JSON.parse([...store.values()][0]);
    assert.equal(a.status,"中断");
    assert.equal(a.queue,.1);
    assert.equal(b.trace,null);
    assert.equal(b.wall,.25);
    assert.equal(a.trace.completed,2);
    panel.close();
});
