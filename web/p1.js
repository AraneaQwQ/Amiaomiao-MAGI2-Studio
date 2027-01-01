// The browser observes node transitions. Server timestamps alone determine queue and wall time.
const key = "amiaomiao.p1.v1";
const fixed = {
    MAGI2LoadModel:"模型配置", MAGI2W4A8TextEncode:"提示词编码",
    AmiaomiaoStudioReferences:"参考编码", AmiaomiaoStudioFrame:"画面与首帧",
    AmiaomiaoStudioSampler:"原片采样", MAGI2Sampler:"原片采样",
    MAGI2Refiner:"精修", AmiaomiaoStudioVAELoader:"编解码配置",
    MAGI2W4A8LoadLoRA:"LoRA 配置", MAGI2Resume:"恢复",
};
const numeric = v => Number.isFinite(v) && v >= 0 ? v : null;
const seconds = v => numeric(v) == null ? "缺测" : v.toFixed(2)+" 秒";
const size = v => numeric(v) == null ? "缺测" : (v/1073741824).toFixed(2)+" GiB";
const percent = v => numeric(v) == null ? "不适用" : (100*v).toFixed(1)+"%";
const fields = (obj, names) => Object.fromEntries(names.split(" ").map(k=>[k,numeric(obj?.[k])]));
const types = new Set(["AmiaomiaoStudioSampler","MAGI2Sampler"]);
const statusNames = {running:"进行中",execution_success:"完成",execution_error:"失败",execution_interrupted:"中断"};

export function phase(graph,id) {
    const type = graph[id]?.class_type;
    if (fixed[type]) return fixed[type];
    if (!["CreateVideo","SaveVideo","AmiaomiaoStudioDecode","MAGI2Decode"].includes(type))
        return /Resume|Checkpoint/.test(type||"") ? "恢复或检查点" : "其他节点";
    let cursor = graph[id], prefix="";
    for(let i=0; cursor && i<12; i++){
        if(cursor.class_type==="MAGI2Refiner"){prefix="精修";break}
        if(types.has(cursor.class_type)){prefix="原片";break}
        const x=cursor.inputs||{};
        cursor=graph[(x.video||x.images||x.samples)?.[0]];
    }
    return prefix+({CreateVideo:"合成",SaveVideo:"保存"}[type]||"解码");
}

function signature(graph,id) {
    const s=graph[id]?.inputs||{}, frame=graph[s.latent_image?.[0]]?.inputs;
    let model=graph[s.model?.[0]], lora=false;
    for(let i=0;i<8 && model && model.class_type!=="MAGI2LoadModel";i++){
        if(model.class_type==="MAGI2W4A8LoadLoRA") lora=true;
        model=graph[model.inputs?.model?.[0]];
    }
    const m=model?.inputs||{};
    // Only known enum values and numbers may cross the export boundary.
    const allowed=(v,list)=>list.includes(v)?v:null;
    return {...fields(frame,"width height seconds fps batch_size"),...fields(s,"steps top_k"),
        ...fields(m,"ram_gb vram_cache_gb experts_per_batch token_chunk"),
        model:allowed(m.model,["entropack_3.4b_sharded","entropack_perexpert_3.4b_sharded","qtip_2bit_sharded"]),
        speed:allowed(s.speed_mode,["Exact","Fast","Balanced","Turbo"]),
        sampler:allowed(s.sampler_name,["euler","unipc2_bh2_shifted","heun"]),
        attention:allowed(s.attention_backend,["Default","Mamad Attention","Flash H8","Sage + SOL","SageAttention","Sol","Spark","Similar"]),
        precision:allowed(m.entropack_compute,["INT8 (Fast)","BF16 (Exact)"]),
        lora,refine:Object.values(graph).some(n=>n.class_type==="MAGI2Refiner"),
        detail:s.show_simulations===true,film:s.film_preview===true,window:m.prefetch_window===-1?-1:numeric(m.prefetch_window),
        direct:typeof m.direct_io==="boolean"?m.direct_io:null, prefetch:typeof m.prefetch==="boolean"?m.prefetch:null};
}

export function cleanTrace(d) {
    const totals=fields(d.totals,"ssd ram vram ssd_bytes ram_bytes vram_bytes used wait_ms");
    if(d.direct != null) for(const k of Object.keys(totals)) totals[k]??=0;
    return {...fields(d,"completed steps steady elapsed"),totals,
        direct:typeof d.direct==="boolean"?d.direct:null,
        io:fields(d.io,"returned unused queue_ms read_ms jobs"),
        gpu:d.gpu?fields(d.gpu,"copy_ms expert_ms overlap_ms overlap_ratio missed samples"):null,
        rows:(Array.isArray(d.rows)?d.rows:[]).slice(0,256).map(r=>fields(r,"seconds wait_ms ram_bytes ssd_bytes vram_bytes used"))};
}

export function summarize(run,graph){
    const stages=run.nodes.map(([id,t],i)=>{
        const end=run.nodes[i+1]?.[1]??run.end;
        return {phase:phase(graph,id),seconds:numeric((end-t)/1000),at:numeric((end-run.t)/1000)};
    });
    return {schema:1,run:run.local,status:statusNames[run.status]||"未知",
        config:signature(graph,run.id),queue:run.queue??null,wall:run.wall??null,
        stages,cached:run.cached.map(id=>phase(graph,id)),trace:run.trace||null,plan:run.plan||null,peak:numeric(run.peak)};
}

export function compare(a,b){
    if(!a?.config || !b?.config) return "暂无可比历史";
    const labels={width:"宽度",height:"高度",seconds:"时长",fps:"帧率",steps:"步数",model:"模型",attention:"注意力",speed:"速度模式",sampler:"采样器",precision:"精度",lora:"LoRA",refine:"精修",detail:"详细计时",film:"逐步预览",window:"预读窗口",direct:"直读",prefetch:"预取",ram_gb:"内存缓存",vram_cache_gb:"显存缓存",token_chunk:"分块",experts_per_batch:"每批专家数",batch_size:"批次"};
    const diff=Object.keys(a.config).filter(k=>a.config[k]!==b.config[k]);
    if(a.plan && b.plan && JSON.stringify(a.plan)!==JSON.stringify(b.plan)) diff.push("内存或显存实际分配");
    if(diff.length) return "条件不同 · "+diff.map(k=>labels[k]||k).join(" / ");
    if(a.status!=="完成" || b.status!=="完成" || a.cached.length || b.cached.length ||
        Object.values(a.config).includes(null) || !b.wall || !a.wall) return "缺测、未完成或存在节点复用，不计算差值";
    return "主要设置相同 · 本次用时变化 "+((a.wall/b.wall-1)*100).toFixed(1)+"%（未比较素材与后台负载）";
}

function snapshot(node){
    return Object.fromEntries((node.graph?._nodes||[]).map(n=>[n.id,{class_type:n.comfyClass,
        inputs:Object.fromEntries((n.inputs||[]).filter(i=>i.link!=null).map(i=>[i.name,[n.graph.links?.[i.link]?.origin_id]]))}]));
}

function records(){
    try {
        const v=JSON.parse(localStorage.getItem(key)||"[]");
        return Array.isArray(v)?v.filter(x=>x?.schema===1 && Array.isArray(x.stages) && Array.isArray(x.cached)).slice(0,20):[];
    }catch{return []}
}

function describe(r){
    const d=r.trace, t=d?.totals, io=d?.io, g=d?.gpu;
    const lines=[
        r.status+"　排队 "+seconds(r.queue)+"　执行 "+seconds(r.wall),
        "浏览器观测阶段（含节点切换延迟）",
        ...r.stages.map(s=>s.phase+"　"+seconds(s.seconds)+(s.phase.endsWith("保存")?"　结束于 +"+seconds(s.at):"")),
        "节点复用　"+(r.cached.join("、")||"无记录"),
    ];
    if(r.plan) lines.push("实际分配计划　内存 "+(r.plan.ram_cache_gb??"—")+" GiB　显存 "+(r.plan.vram_cache_gb??"—")+" GiB");
    if(r.peak!=null) lines.push("采样器报告峰值　"+r.peak+" GiB");
    if(!d) return lines.concat("采样明细缺测，可能复用缓存或未进入采样。").join("\n");
    lines.push("", "采样器内实测　"+seconds(d.elapsed)+"　稳态 "+seconds(d.steady)+"/步",
        ...d.rows.map((x,i)=>"第 "+(d.completed-d.rows.length+i+1)+" 步　"+seconds(x.seconds)+"　CPU 取数 "+seconds(x.wait_ms==null?null:x.wait_ms/1000)),
        "", "权重块来源 · 累计",
        ...[["vram","显存"],["ram","内存"],["ssd","文件读取"]].map(([k,n])=>n+"　"+(t[k]??"—")+" 次　"+size(t[k+"_bytes"])),
        "直读　"+(d.direct==null?"缺测":d.direct?"开启":"关闭或已回退"),
        "预读返回 "+size(io.returned)+"　使用 "+size(t.used)+"　未用 "+size(io.unused),
        "预读有效率 "+percent(io.returned && t.used!=null?t.used/io.returned:null),
        "线程累计排队 "+seconds(io.queue_ms==null?null:io.queue_ms/1000)+"　读取 "+seconds(io.read_ms==null?null:io.read_ms/1000),
        "线程可并行。文件字节不代表物理磁盘读数。",
        "", "GPU 复制与专家计算");
    if(g) lines.push("复制 "+seconds(g.copy_ms/1000)+"　计算 "+seconds(g.expert_ms/1000),
        "重叠 "+seconds(g.overlap_ms/1000)+"　占复制 "+percent(g.overlap_ratio),
        "区间 "+g.samples+"　缺测 "+g.missed+"（不含注意力和解压）");
    else lines.push("缺测。运行前打开「性能模拟」可采集详细 CUDA 计时。");
    lines.push("CPU 取数等待不能用于推断 GPU 空闲。编译与物理磁盘读取未单独测量。");
    return lines.join("\n");
}

export function diagnostics(api,node,head){
    let active=null, latest=null, dialog=null, lastTrace=null;
    const button=document.createElement("button");
    button.type="button";
    button.textContent="诊断与历史";
    button.style.cssText="cursor:pointer;background:#162d39;color:#63e3ce;border:1px solid #30575d;border-radius:7px;font:12px system-ui;padding:3px 9px";
    head.insertBefore(button,head.lastChild);
    button.addEventListener("pointerdown",e=>e.stopPropagation());
    button.onclick=()=>{
        dialog?.close();
        const box=document.createElement("dialog");
        dialog=box;
        box.style.cssText="width:min(580px,89vw);max-height:80vh;background:#101827;color:#e2eaf8;border:1px solid #35505f;border-radius:14px;padding:20px;overflow:auto;font:14px system-ui";
        const title=document.createElement("strong");
        title.textContent="MAGI-2　执行诊断";
        const close=button.cloneNode(false);
        close.textContent="关闭";
        close.style.float="right";
        close.onclick=()=>box.close();
        box.append(close,title,document.createElement("hr"));
        const list=records();
        if(latest && !list.some(x=>x.run===latest.run)) list.unshift(latest);
        if(active) list.unshift(summarize({...active,status:"running",end:performance.now()},active.graph));
        const select=document.createElement("select");
        select.style.cssText="width:100%;padding:8px;margin:8px 0;background:#1d2d40;color:white";
        list.forEach((r,i)=>select.add(new Option("#"+(i+1)+"　"+r.status+"　"+seconds(r.wall)+"　"+(r.config?.width??"—")+" × "+(r.config?.height??"—"),i)));
        const summary=document.createElement("p"), body=document.createElement("pre");
        summary.style.color="#64dcc5";
        body.style.cssText="font:13px/1.8 system-ui;white-space:pre-wrap;overflow-wrap:anywhere";
        const show=()=>{
            const i=Number(select.value);
            summary.textContent=compare(list[i],list[i+1]);
            body.textContent=list[i]?describe(list[i]):"还没有完成的任务。历史仅保存在当前浏览器，最多 20 条。";
        };
        select.onchange=show;
        show();
        const save=button.cloneNode(false);
        save.textContent="导出本页最近结束的任务 · 脱敏 JSON";
        save.disabled=!latest;
        save.onclick=()=>{
            if(!latest) return;
            const link=document.createElement("a");
            link.href=URL.createObjectURL(new Blob([JSON.stringify(latest,null,2)],{type:"application/json"}));
            link.download="magi2-performance.json";
            link.click();
            setTimeout(()=>URL.revokeObjectURL(link.href),2000);
        };
        const note=document.createElement("p");
        note.textContent="窗口显示打开时的快照。只保留本浏览器最近 20 条，刷新后可查看历史。";
        box.append(select,summary,body,save,note);
        document.body.append(box);
        box.onclose=()=>{box.remove();if(dialog===box)dialog=null};
        box.showModal();
    };
    const refresh=()=>node.setDirtyCanvas?.(true,false);
    let epoch=0, latestEpoch=0;
    const start=({detail:d})=>{
        epoch++;
        active=null;
        lastTrace=null;
        if(!node.widgets?.find(w=>w.name==="live_metrics")?.value || !d?.prompt_id) return;
        active={pid:d.prompt_id,local:globalThis.crypto?.randomUUID?.()||String(Date.now()),
            epoch,id:String(node.id),t:performance.now(),stamp:d.timestamp,nodes:[],cached:[],graph:snapshot(node)};
    };
    const matches=d=>active && d?.prompt_id===active.pid;
    const finish=async({type,detail:d})=>{
        if(!matches(d)) return;
        const r=active;
        active=null;
        lastTrace=null;
        r.end=performance.now();
        r.status=type;
        r.wall=numeric((d.timestamp-r.stamp)/1000);
        if(!r.seen && !r.cached.includes(r.id) && !r.nodes.some(([id])=>id===r.id) &&
           !r.nodes.some(([id])=>fixed[r.graph[id]?.class_type])) return;
        button.textContent=statusNames[type]+" · 详情";
        refresh();
        try{
            for(const ms of [150,500,1400]){
                await new Promise(resolve=>setTimeout(resolve,ms));
                const data=await (await api.fetchApi("/history/"+encodeURIComponent(r.pid))).json();
                const prompt=data?.[r.pid]?.prompt;
                if(!prompt) continue;
                if(!types.has(prompt[2]?.[r.id]?.class_type)) return;
                r.graph=prompt[2];
                r.queue=numeric((r.stamp-prompt[3]?.create_time)/1000);
                break;
            }
        }catch{/* offline: retain observed timings only */}
        const record=summarize(r,r.graph);
        if(r.epoch>=latestEpoch){ latest=record; latestEpoch=r.epoch; }
        try{
            const list=records().filter(x=>x.run!==record.run);
            localStorage.setItem(key,JSON.stringify([record,...list].slice(0,20)));
        }catch{ /* private browsing */ }
    };
    const events=[
        ["execution_start",e=>{start(e);button.textContent="诊断与历史"}],
        ["execution_cached",({detail:d})=>{if(matches(d))active.cached=(d.nodes||[]).map(String)}],
        ["executing",({detail:d})=>{
            if(!active || (d?.prompt_id && !matches(d)))return;
            const id=typeof d==="object"?d?.node:d;
            if(id==null)return;
            active.nodes.push([String(id),performance.now()]);
            const label=phase(active.graph,id);
            button.textContent=(label==="原片采样"?"采样":label)+" · 详情";
        }],
        ["magi2-live-monitor",({detail:d})=>{
            if(!active || !d || String(d.node)!==active.id || (d.prompt_id&&!matches(d)))return;
            if(d.phase==="start")active.seen=true;
            if(d.fit) active.plan=fields(d.fit,"ram_cache_gb vram_cache_gb experts_per_batch token_chunk");
            if(d.phase==="done")active.peak=numeric(d.vram_peak_gb);
            if(d.p1){
                const next=cleanTrace(d.p1);
                if(d.p1.state==="sampling" && active.trace && next.completed===active.trace.completed+1)
                    next.rows=active.trace.rows.concat(next.rows).slice(-256);
                lastTrace=active.trace=next;
                active.seen=true;
            }
        }],
        ...Object.keys(statusNames).map(k=>[k,finish])
    ];
    return {events,owns:matches,close:()=>{epoch++;active=null;lastTrace=null;dialog?.close()},
        caption(){
            const d=lastTrace;
            if(!d?.completed)return "稳态步速与剩余时间估算中";
            const wait=d.totals.wait_ms;
            return (d.steady==null?"估算中":d.steady.toFixed(1)+" 秒/步 · 预计剩余 "+Math.round(d.steady*Math.max(0,d.steps-d.completed))+" 秒")+
                " · CPU 累计取数 "+seconds(wait==null?null:wait/1000);
        }};
}
