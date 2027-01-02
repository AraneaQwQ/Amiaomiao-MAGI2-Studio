import {zh,labels,advice} from "./studio_zh.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

// TARA-H3 / H3-Hourglass palette matching web/magi2_monitor.js
const C = {
  bg: "#0b1020",
  panel: "#111a31",
  border: "#293854",
  text: "#e6edf7",
  muted: "#8ea0bd",
  teal: "#4fe3ce",
  cyan: "#5fc3f0",
  indigo: "#7f93ff",
  amber: "#ff9a6b",
};

function makeStyle() {
  if (document.getElementById("magi2-advisor-style")) return;
  const st = document.createElement("style");
  st.id = "magi2-advisor-style";
  st.textContent = `
    .m2a-card {
      overflow: auto; overflow-wrap: anywhere;
      background: ${C.bg};
      border: 1px solid ${C.border};
      border-radius: 10px;
      padding: 10px 11px;
      color: ${C.text};
      font: 11.5px/1.38 ui-sans-serif, system-ui, -apple-system, sans-serif;
      box-sizing: border-box;
      width: 100%;
    }
    .m2a-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 8px; }
    .m2a-title { font-weight: 700; letter-spacing: 0.04em; font-size: 11px; color: ${C.cyan}; text-transform: uppercase; }
    .m2a-pill { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; border: 1px solid ${C.border}; background: ${C.panel}; white-space: nowrap; }
    .m2a-pill.ram { color: ${C.teal}; border-color: rgba(79,227,206,0.45); }
    .m2a-pill.hyb { color: ${C.cyan}; border-color: rgba(95,195,240,0.45); }
    .m2a-pill.str { color: ${C.amber}; border-color: rgba(255,154,107,0.45); }
    .m2a-hw { background: ${C.panel}; border: 1px solid ${C.border}; border-radius: 7px; padding: 6px 8px; margin-bottom: 7px; color: ${C.muted}; font-size: 11px; }
    .m2a-hw b { color: ${C.text}; font-weight: 600; }
    .m2a-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-bottom: 7px; }
    .m2a-kv { background: ${C.panel}; border: 1px solid ${C.border}; border-radius: 6px; padding: 4px 7px; }
    .m2a-kv .k { font-size: 9.5px; color: ${C.muted}; text-transform: uppercase; letter-spacing: 0.04em; }
    .m2a-kv .v { font-size: 11.5px; font-weight: 600; color: ${C.text}; margin-top: 1px; }
    .m2a-cmd { font: 10.5px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace; background: #070b16; border: 1px solid ${C.border}; border-radius: 6px; padding: 5px 7px; color: ${C.teal}; word-break: break-all; margin-bottom: 7px; }
    .m2a-warn { background: rgba(255,154,107,0.10); border: 1px solid rgba(255,154,107,0.40); color: #ffd4bf; border-radius: 6px; padding: 5px 7px; font-size: 10.5px; margin-bottom: 7px; }
    .m2a-actions { display: flex; gap: 6px; align-items: center; }
    .m2a-btn { flex: 1; border: 1px solid ${C.border}; border-radius: 6px; padding: 6px 8px; cursor: pointer; font-weight: 600; font-size: 11px; color: ${C.bg}; background: linear-gradient(90deg, ${C.teal}, ${C.cyan}); }
    .m2a-btn.sec { flex: 0 0 auto; white-space: nowrap; color: ${C.text}; background: ${C.panel}; }
    .m2a-btn:hover { filter: brightness(1.08); }
    .m2a-btn:disabled { opacity: 0.55; cursor: default; filter: none; }
    .m2a-btn svg { width: 12px; height: 12px; vertical-align: -2px; margin-right: 4px; }
    .m2a-time { background: ${C.panel}; border: 1px solid ${C.border}; border-radius: 7px; padding: 7px 8px; margin-bottom: 7px; font-size: 11px; color: ${C.muted}; }
    .m2a-time .big { font-size: 17px; font-weight: 700; color: ${C.teal}; }
    .m2a-time .row { display: flex; justify-content: space-between; margin-top: 2px; }
    .m2a-time .row b { color: ${C.text}; font-weight: 600; }
    .m2a-status { margin-top: 5px; font-size: 10px; color: ${C.muted}; min-height: 13px; }
  `;
  document.head.appendChild(st);
}

function setWidget(node, name, value) {
  if (!node?.widgets || value === undefined || value === null) return false;
  const w = node.widgets.find((item) => item.name === name);
  if (!w) return false;
  if (w.options?.values && !w.options.values.includes(value)) return false;
  w.value = value;
  if (typeof w.callback === "function") {
    try { w.callback(value); } catch (_) { /* ignore widget callback errors */ }
  }
  return true;
}

const COPY_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
  '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

function duration(seconds) {
  const s = Math.round(seconds || 0);
  if (s < 90) return `${s} 秒`;
  return s < 600 ? `${Math.floor(s / 60)} 分 ${String(s % 60).padStart(2, "0")} 秒` : `${Math.round(s / 60)} 分钟`;
}

function advisorType(node) {
  return ({AmiaomiaoStudioSampler:"MAGI2Sampler", AmiaomiaoStudioDecode:"MAGI2Decode",
           AmiaomiaoStudioFrame:"MAGI2EmptyLatent"})[node.type] || node.type;
}
function widgetValue(type, name) {
  const n = (app?.graph?._nodes || []).find((x) => advisorType(x) === type && x.mode !== 2 && x.mode !== 4);
  return n?.widgets?.find((w) => w.name === name)?.value;
}

// The nodes worth sharing. Folder fields are left out: they can show the user's name.
const SHARED = [
  ["MAGI2LoadModel", "Model", ["model", "ram_gb", "vram_preset", "entropack_compute"], ["vram_cache_gb", "experts_per_batch", "token_chunk"]],
  ["MAGI2W4A8LoadLoRA", "LoRA", ["lora", "strength", "skip_layers"]],
  ["MAGI2EmptyLatent", "Video", ["width", "height", "seconds", "fps", "batch_size"]],
  ["MAGI2Sampler", "Sampler", ["steps", "sampler_name", "scheduler", "speed_mode", "top_k", "video_shift", "audio_shift", "attention_backend", "spark_warmup", "grow"]],
  ["MAGI2Decode", "Decode", ["tile_size"]],
];

function settingsText() {
  const lines = [];
  for (const [type, label, names, manual] of SHARED) {
    for (const n of app?.graph?._nodes || []) {
      if (advisorType(n) !== type || n.mode === 2 || n.mode === 4) continue;
      const get = (name) => n.widgets?.find((w) => w.name === name)?.value;
      const all = manual && get("vram_preset") === "Manual" ? [...names, ...manual] : names;
      const values = all.filter((name) => get(name) !== undefined).map((name) => `${labels[name]||name} ${String(zh(get(name))).split(/[\\/]/).pop()}`);
      lines.push(`${({Model:"主模型",Video:"画面",Sampler:"采样",Decode:"解码"})[label]||label} · ${values.join(", ")}`);
    }
  }
  return lines.length ? lines : ["画布中没有 MAGI-2 节点"];
}

function shareText(data) {
  const hw = data.hardware || {}, rec = data.recommendation || {}, est = rec.estimate, speed = rec.speed || {};
  const lines = ["MAGI-2 硬件顾问", "", `设备 · ${hw.gpu_name} (${hw.vram_gb} GB), ${hw.ram_total_gb} GB 内存`];
  if (speed.disk_gb_s) lines.push(`读取速度 ${speed.disk_gb_s} GB/s，显卡 ${speed.card_tflops ?? "?"} TFLOPS`);
  const epCompute = rec.quant_key?.startsWith("entropack") && rec.entropack_compute ? `, 专家计算 ${zh(rec.entropack_compute)}` : "";
  lines.push("", "当前设置", ...settingsText(), "", "建议配置",
    `模型 · ${zh(rec.quant_label)}，保留当前内存上限，显存预设 ${zh(rec.vram_preset)}${epCompute}`,
    `采样 · ${rec.steps} 步${rec.use_dmd2_lora ? "（启用 DMD2 LoRA，关闭时 8 步）" : "（无需 LoRA）"}，顾问建议注意力 ${zh(rec.attention_backend)}`,
    `解码分块 · ${rec.tile_size}`);
  if (est) {
    lines.push("", `耗时预估（${est.attention || "算法未标明"}） · ${rec.width}x${rec.height}, ${rec.video_seconds} 秒 · ${rec.fps} FPS，约 ${duration(est.seconds)} (${est.from_runs ? "本机历史" : est.measured ? "估算" : "粗估"})`,
      `预计显存约 ${est.vram_needed_gb} GB${est.fits ? "" : "（显存不足）"}`);
  }
  if (rec.warnings?.length) lines.push("", "提示", ...rec.warnings.map((w) => `- ${advice(w)}`));
  return lines.join("\n");
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {  // a page that is not on localhost or https has no clipboard
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
}

const FOLLOW = "Auto (Recommend Best)";
function activeLoader() {
  const nodes = (app.graph?._nodes || []).filter(n => n.type === "MAGI2LoadModel" && ![2,4].includes(n.mode));
  return nodes.length === 1 ? nodes[0] : null;
}
function loaderName() {
  const n = activeLoader();
  if (!n) return "<no-unique-loader>";
  const value = key => n.widgets.find(w => w.name === key)?.value;
  return value("model_path_override") ? "<override>" : value("model") || "";
}
function applyMemory(n, rec) {
  const changes = {vram_preset: rec.vram_preset};
  if (rec.vram_preset === "Manual") changes.vram_cache_gb = rec.vram_cache_gb;
  for (const [key, value] of Object.entries(changes)) {
    const w = n.widgets.find(x => x.name === key);
    if (!w || value == null || (Array.isArray(w.options?.values) && !w.options.values.includes(value))
        || n.inputs?.some(i => i.name === key && i.link != null)) return false;
  }
  app.graph.beforeChange?.();
  try {
    for (const [key, value] of Object.entries(changes)) setWidget(n, key, value);
    n.setDirtyCanvas?.(true, true);
  } finally { app.graph.afterChange?.(); }
  return true;
}

app.registerExtension({
  name: "magi2.hardware_advisor",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "MAGI2HardwareAdvisor") return;
    makeStyle();

    const origCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function (...args) {
      const res = origCreated?.apply(this, args);
      const node = this;
      let latestRec = null;
      let latestData = null;

      const root = document.createElement("div");
      root.className = "m2a-card";
      root.innerHTML = `
        <div class="m2a-top">
          <div class="m2a-title">MAGI-2 · 硬件顾问</div>
          <div class="m2a-pill hyb" data-role="pill">检测中…</div>
        </div>
        <div class="m2a-hw" data-role="hw">正在检测显卡、内存、磁盘和模型…</div>
        <div class="m2a-time" data-role="time" style="display:none"></div>
        <div style="margin:5px 0;font-weight:600">建议配置 · 只应用显存建议</div>
        <div class="m2a-grid" data-role="grid"></div>
        <div class="m2a-cmd" data-role="cmd"></div>
        <div class="m2a-warn" data-role="warn" style="display:none"></div>
        <div class="m2a-actions">
          <button class="m2a-btn" data-role="apply" type="button">应用显存建议</button>
          <button class="m2a-btn sec" data-role="copy" type="button" title="复制当前参数和推荐配置">${COPY_ICON}复制</button>
          <button class="m2a-btn sec" data-role="refresh" type="button">刷新</button>
        </div>
        <div class="m2a-actions" style="margin-top:6px">
          <button class="m2a-btn sec" style="flex:1" data-role="measure" type="button" title="读取部分模型文件并短时测试显卡，约 5 秒。不会改写模型。">测速</button>
        </div>
        <div class="m2a-status" data-role="status"></div>
      `;

      const elPill = root.querySelector('[data-role="pill"]');
      const elHw = root.querySelector('[data-role="hw"]');
      const elTime = root.querySelector('[data-role="time"]');
      const elMeasure = root.querySelector('[data-role="measure"]');
      const elGrid = root.querySelector('[data-role="grid"]');
      const elCmd = root.querySelector('[data-role="cmd"]');
      const elWarn = root.querySelector('[data-role="warn"]');
      const elStatus = root.querySelector('[data-role="status"]');

      const getVal = (name, fallback) => {
        const w = node.widgets?.find((x) => x.name === name);
        return w ? w.value : fallback;
      };

      const simulation = node.widgets.filter(w => ["override_ram_gb","override_vram_gb","width","height","seconds","fps"].includes(w.name));
      let expanded = false;
      function layout() {
        const filled = simulation.some(w => Number(w.value) > 0);
        for (const w of simulation) {
          w.hidden = !(expanded || filled);
          w.options = {...w.options, hidden:w.hidden};
        }
        node.setSize([Math.max(node.size[0], 400), expanded || filled ? 958 : 814]);
        node.setDirtyCanvas?.(true,true);
      }
      const menu = node.getExtraMenuOptions;
      node.getExtraMenuOptions = function(canvas, options) {
        const result = menu?.call(this,canvas,options);
        options.unshift({content: expanded ? "收起模拟参数（非零值保持显示）" : "展开模拟参数",
          callback: () => { expanded = !expanded; layout(); }});
        return result;
      };
      function syncAttention() {
        const cell = elGrid.querySelector("[data-current-attention]");
        if (!cell) return;
        const samplers = (app.graph?._nodes || []).filter(n =>
          ["MAGI2Sampler","MAGI2W4A8Sampler"].includes(advisorType(n)) && n.mode !== 2 && n.mode !== 4);
        const names = samplers.map(n => n.inputs?.some(i => i.name === "attention_backend" && i.link != null)
          ? "外接输入" : n.widgets?.find(w => w.name === "attention_backend")?.value || "未设置");
        const label = [...new Set(names)].join(" / ") || "未找到采样器";
        if (cell.textContent !== label) cell.textContent = label;
      }
      const render = (data) => {
        const hw = data.hardware || {};
        const rec = data.recommendation || {};
        latestRec = rec;
        latestData = data;

        elPill.textContent = advice(rec.storage_mode || '') || "—";
        elPill.className = "m2a-pill " + (rec.storage_short === "ALL_RAM" ? "ram" : rec.storage_short === "HYBRID" ? "hyb" : "str");

        const badge = rec.model_installed ? "已安装" : "未下载";
        elHw.innerHTML =
          `<b>${hw.gpu_name || "GPU"}</b> · <b>${hw.vram_gb ?? 0} GiB</b> 显存 | ` +
          `<b>${hw.ram_total_gb ?? 0} GiB</b> 内存 | <b>${hw.disk_free_gb ?? 0} GiB</b> 磁盘可用<br>` +
          `量化方案 · <b>${zh(rec.quant_label) || "—"}</b> (${badge})<br>` +
          (rec.speed?.disk_gb_s
            ? `读取速度 <b>${rec.speed.disk_gb_s} GB/s</b> · 显卡 <b>${rec.speed.card_tflops ?? "?"} TFLOPS</b>`
            : "尚未测速");

        const est = rec.estimate;
        elTime.style.display = est ? "block" : "none";
        if (est) {
          const kind = est.from_runs ? "依据本机历史" : est.measured ? "估算" : "粗估，可点击测速";
          const row = (k, v) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
          const others = (rec.estimates || []).filter((o) => o.attention !== est.attention);
          elTime.innerHTML =
            `<span class="big">≈ ${duration(est.seconds)}</span> ${kind}` +
            row("视频", `${rec.width}×${rec.height}, ${rec.video_seconds} 秒 · ${rec.fps} FPS · ${est.steps} 步`) +
            row("估算所用注意力", zh(est.attention || "未标明")) +
            row("单步耗时", duration(est.step)) +
            row("每步读取模型", duration(est.reading)) +
            row("预计显存", `${est.vram_needed_gb} GB${est.fits ? "" : "，显存不足"}`) +
            row("当前尺寸最长时长", `${est.longest_seconds} 秒`) +
            others.map((o) => row(`使用 ${zh(o.attention)}`, `≈ ${duration(o.seconds)}`)).join("");
        }

        const kvs = [
          ["ram_gb", `自动参考值 ${rec.ram_gb ?? 0} GiB · 保留当前上限`],
          ["vram_preset", rec.vram_preset === "Manual" ? `手动（${rec.vram_cache_gb} GB）` : rec.vram_preset],
          ["注意力 · 当前选择", ""],
          ["注意力 · 顾问建议", rec.attention_backend || "暂无建议"],
          ["tile_size", (rec.tile_size ?? -1) < 0 ? "自动" : String(rec.tile_size)],
          ["resolution", `${rec.width}×${rec.height}`],
          ["steps", rec.use_dmd2_lora ? `DMD2 开启 ${rec.steps} 步，关闭 8 步` : `${rec.steps} 步，无需 LoRA`],
        ];
        if (rec.quant_key?.startsWith("entropack") && rec.entropack_compute) {
          kvs.push(["entropack_compute", rec.entropack_compute]);
        }
        elGrid.innerHTML = kvs.map(([k, v]) => `<div class="m2a-kv"><div class="k">${labels[k]||k}</div><div class="v"${k === "注意力 · 当前选择" ? " data-current-attention" : ""}>${zh(v)}</div></div>`).join("");
        syncAttention();
        elCmd.style.display = "none";

        if (rec.warnings?.length) {
          elWarn.style.display = "block";
          elWarn.innerHTML = rec.warnings.map((w) => `• ${advice(w)}`).join("<br>");
        } else {
          elWarn.style.display = "none";
          elWarn.textContent = "";
        }
        node.setSize([Math.max(node.size[0] || 380, 380), Math.max(node.size[1] || 420, 420)]);
        node.setDirtyCanvas?.(true, true);
      };

      const samplerSteps = () => widgetValue("MAGI2Sampler", "steps") || widgetValue("MAGI2W4A8Sampler", "steps") || 0;
      const apply = root.querySelector('[data-role="apply"]');
      const choice = node.widgets.find(w => w.name === "model_choice");
      const simulated = () => ["override_ram_gb", "override_vram_gb"].some(k => Number(getVal(k, 0)) > 0);
      const frameKey = () => ["width", "height", "seconds", "fps"].map(k => widgetValue("MAGI2EmptyLatent",k)).join("/");
      let requestedFrame, requestedSteps, requestedModel, requestId = 0;
      choice.options.values = [FOLLOW];
      apply.disabled = elMeasure.disabled = true;
      apply.title = "只更新显存预设及对应的手动显存缓存。保留内存上限、精度、步数与注意力。";
      const fetchAdvice = async () => {
        layout();
        const id = ++requestId;
        requestedFrame = frameKey();
        requestedSteps = samplerSteps();
        requestedModel = loaderName();
        latestRec = latestData = null;
        apply.disabled = elMeasure.disabled = true;
        elStatus.textContent = "正在检测硬件…";
        const qs = new URLSearchParams({
          loader: requestedModel, goal: String(getVal("goal", "Balanced (Recommended)")),
          model_choice: String(getVal("model_choice", "Auto (Recommend Best)")),
          override_vram_gb: String(getVal("override_vram_gb", 0)),
          override_ram_gb: String(getVal("override_ram_gb", 0)),
          width: String(getVal("width", 0) || widgetValue("MAGI2EmptyLatent", "width") || 0),
          height: String(getVal("height", 0) || widgetValue("MAGI2EmptyLatent", "height") || 0),
          seconds: String(getVal("seconds", 0) || widgetValue("MAGI2EmptyLatent", "seconds") || 0),
          fps: String(getVal("fps", 0) || widgetValue("MAGI2EmptyLatent", "fps") || 0),
          steps: String(requestedSteps),
        });
        try {
          const resp = await api.fetchApi(`/magi2/hardware_advisor?${qs.toString()}`);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = await resp.json();
          if (id !== requestId) return;
          const catalog = data.catalog || {};
          choice.options.values = [FOLLOW, ...new Set(Object.values(catalog))];
          const issues = (data.issues || []).join(" · ");
          if (!data.recommendation) {
            elHw.textContent = !Object.keys(catalog).length ? "未发现完整的本机主模型" : "当前选择不可用，请检查主模型或重新选择";
            elPill.textContent = "暂无建议";
            elTime.style.display = "none";
            elGrid.textContent = elCmd.textContent = elWarn.textContent = "";
            elStatus.textContent = issues || "检查模型路径与分片后刷新";
            return;
          }
          render(data);
          elMeasure.disabled = false;
          const match = activeLoader() && requestedModel === loaderName() &&
            catalog[requestedModel] === latestRec.quant_label && !simulated();
          apply.disabled = !match;
          elStatus.textContent = [match ? "仅建议 · 应用仅更新显存策略，保留内存上限与注意力" : "仅供估算 · 请核对主模型与模拟容量", issues].filter(Boolean).join(" · ");
        } catch (err) {
          if (id !== requestId) return;
          elStatus.textContent = `无法获取硬件建议 · ${err}`;
        }
      };

      root.querySelector('[data-role="apply"]').addEventListener("click", () => {
        const n = activeLoader();
        if (!n || !latestRec || apply.disabled || simulated() || requestedModel !== loaderName()) return;
        elStatus.textContent = applyMemory(n, latestRec)
          ? "已应用显存建议，内存上限、精度和采样保持不变" : "存在外部接线或不兼容的控件，未修改";
      });
      root.querySelector('[data-role="refresh"]').addEventListener("click", fetchAdvice);
      root.querySelector('[data-role="copy"]').addEventListener("click", async () => {
        if (!latestData) return;
        elStatus.textContent = (await copyText(shareText(latestData))) ? "已复制" : "浏览器未允许复制。";
      });
      elMeasure.addEventListener("click", async () => {
        elMeasure.disabled = true;
        elStatus.textContent = "正在测试磁盘和显卡…";
        let message = "测速完成";
        try {
          const resp = await api.fetchApi(`/magi2/measure_speed?folder=${encodeURIComponent(latestRec?.quant_folder || "")}`, { method: "POST" });
          const row = await resp.json();
          if (row.error) message = row.error;
          else await fetchAdvice();
        } catch (err) {
          message = `测速失败 · ${err}`;
        }
        elStatus.textContent = message;
        elMeasure.disabled = !latestRec;
      });

      node.addDOMWidget("advisor_panel", "html", root, {
        serialize: false,
        hideOnZoom: false,
      });

      for (const wname of ["goal", "model_choice", "override_vram_gb", "override_ram_gb", "width", "height", "seconds", "fps"]) {
        const w = node.widgets?.find((x) => x.name === wname);
        if (!w) continue;
        const origCb = w.callback;
        w.callback = function (...cbArgs) {
          const r = origCb?.apply(this, cbArgs);
          fetchAdvice();
          return r;
        };
      }

      // Track sampler and loader edits
      // made directly on the sampler and workflows loaded after this panel.
      const draw = node.onDrawForeground;
      let refreshTimer = setTimeout(fetchAdvice, 150);
      node.onDrawForeground = function (...drawArgs) {
        syncAttention();
        const steps = samplerSteps();
        if (steps !== requestedSteps || requestedModel !== loaderName() || requestedFrame !== frameKey()) {
          requestedFrame = frameKey();
          requestedModel = loaderName();
          ++requestId;
          apply.disabled = true;
          requestedSteps = steps;
          clearTimeout(refreshTimer);
          refreshTimer = setTimeout(fetchAdvice, 250);
        }
        return draw?.apply(this, drawArgs);
      };
      return res;
    };
  },
});
