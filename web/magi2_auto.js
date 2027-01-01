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
        let disabled;
        if (MANUAL_ONLY.includes(w.name)) disabled = preset.value !== "Manual";
        else if (["entropack_compute", "prefetch_window"].includes(w.name)) disabled = !ep;
        else if (["progressive_experts_dir", "progressive_bpw"].includes(w.name)) disabled = !model.includes("non_moe");
        else if (["prefetch", "fast_grouped_mm"].includes(w.name)) disabled = ep;
        else if (w.name === "keep_in_ram") disabled = !ep && !model.includes("qtip");
        else if (["direct_io", "model_path_override"].includes(w.name)) disabled = false;
        else continue;
        if (node.inputs?.some(i => i.name === w.name && i.link != null)) continue;
        w.hidden = false;
        w.options = {...w.options, hidden: false};
        w.disabled = disabled;
    }
    const height = node.computeSize()[1];
    if (height > node.size[1]) node.setSize?.([node.size[0], height]);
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
        const configured = node.onConfigure;
        node.onConfigure = function (...args) {
            const out = configured?.apply(this, args);
            refresh(node);
            return out;
        };
        refresh(node);
    },
});
