import { app } from "../../scripts/app.js";

// Load Model: these fields count only when vram_preset is Manual. Grey them out otherwise.
const MANUAL_ONLY = ["vram_cache_gb", "experts_per_batch", "token_chunk"];

function refresh(node) {
    const preset = node.widgets?.find((w) => w.name === "vram_preset");
    if (!preset) return;
    const model = String(node.widgets.find(w => w.name === "model_path_override")?.value ||
                         node.widgets.find(w => w.name === "model")?.value || "").toLowerCase();
    const ep = model.includes("entropack");
    for (const w of node.widgets) {
        let hidden;
        if (MANUAL_ONLY.includes(w.name)) hidden = preset.value !== "Manual";
        else if (w.name === "entropack_compute") hidden = !ep;
        else if (w.name === "progressive_bpw") hidden = !model.includes("non_moe");
        else if (["prefetch", "fast_grouped_mm"].includes(w.name)) hidden = ep || !node.showStudioIO;
        else if (w.name === "keep_in_ram") hidden = !node.showStudioIO || (!ep && !model.includes("qtip"));
        else if (w.name === "direct_io") hidden = !node.showStudioIO;
        else continue;
        w.hidden = hidden;
        w.options = {...w.options, hidden};
    }
    node.setSize?.([node.size[0], node.computeSize()[1]]);
    node.setDirtyCanvas?.(true, true);
}

app.registerExtension({
    name: "MAGI2.AutoFields",
    nodeCreated(node) {
        if (node.comfyClass !== "MAGI2LoadModel") return;
        const preset = node.widgets?.find((w) => w.name === "vram_preset");
        if (!preset) return;
        for (const field of node.widgets.filter(w => ["model", "model_path_override", "vram_preset"].includes(w.name))) {
            const before = field.callback;
            field.callback = function (...args) {
                const out = before?.apply(this, args);
                refresh(node);
                return out;
            };
        }
        const menu = node.getExtraMenuOptions;
        node.getExtraMenuOptions = function (canvas, options) {
            const result = menu?.call(this, canvas, options);
            options.unshift({
                content: this.showStudioIO ? "收起读取与缓存设置" : "展开读取与缓存设置",
                callback: () => {
                    this.showStudioIO = !this.showStudioIO;
                    refresh(this);
                }
            });
            return result;
        };
        const configured = node.onConfigure;
        node.onConfigure = function (...args) {
            const out = configured?.apply(this, args);
            refresh(node);
            return out;
        };
        refresh(node);
    },
});
