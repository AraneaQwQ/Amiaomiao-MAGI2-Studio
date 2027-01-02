// Presentation only. Keep socket names, option values and filenames intact.
import {app} from "../../scripts/app.js";

const scope=new Set(["MAGI2HardwareAdvisor","MAGI2LoadModel","MAGI2W4A8LoadLoRA","MAGI2Refiner",
 "AmiaomiaoStudioCanvas","AmiaomiaoStudioFrame","AmiaomiaoStudioSampler","MAGI2Sampler"]);
export const labels={
 goal:"优化目标",model_choice:"本机模型",override_vram_gb:"模拟显存 (GB)",override_ram_gb:"模拟内存 (GB)",
 width:"宽度",height:"高度",seconds:"时长（秒）",fps:"帧率",batch_size:"批量生成数",first_frame:"首帧图像",
 guide_audio:"引导音频",vae_name:"首帧编码模型",vae:"外接 VAE",vae_config:"VAE 配置",latent:"画面参数",
 model:"主模型",ram_gb:"内存上限 (GiB，0 自动)",prefetch_window:"预读 (-1 自适应 / 0 自动)",film_preview:"逐步快速预览",vram_preset:"显存预设",vram_cache_gb:"显存缓存 (GB)",
 experts_per_batch:"每批专家数",token_chunk:"每块 Token 数",prefetch:"权重预取",fast_grouped_mm:"快速分组矩阵乘法",
 direct_io:"磁盘直读",model_path_override:"自定义模型路径",progressive_experts_dir:"渐进专家目录",
 progressive_bpw:"渐进量化位宽",keep_in_ram:"保留内存缓存",entropack_compute:"专家计算精度",
 lora:"LoRA 文件",strength:"强度",lora_path_override:"自定义 LoRA 路径",skip_layers:"跳过的层",
 first_step:"起始步",last_step:"结束步",samples:"采样结果",positive:"正向条件",refiner:"精修模型",
 enabled:"启用精修",seconds_at_once:"分段秒数（0 自动）",picture_parts:"画面分块（0 自动）",guidance:"引导强度",shift:"精修偏移",negative_prompt:"精修负面提示词",
 one_step_lora:"单步精修 LoRA",size:"放大方式",seed:"种子",noise:"重绘噪声",text:"精修提示词",
 control_after_generate:"生成后种子",latent_image:"画面参数",sampler:"外接采样器",sigmas:"噪声序列",
 ref_latents:"参考编码",report:"采样报告",steps:"步数",sampler_name:"采样算法",scheduler:"调度器",speed_mode:"速度模式",
 live_metrics:"实时指标",top_k:"每次选用的专家数",video_shift:"视频偏移",audio_shift:"音频偏移",attention_backend:"注意力算法",
 spark_keep_percent:"Spark 保留比例",preview_step:"首次预览步数",save_resume_checkpoint:"保存续跑检查点",
 spark_warmup:"Spark 预热",grow:"渐进分辨率",show_simulations:"性能模拟",tile_size:"解码分块",attention:"注意力算法",resolution:"分辨率"
};
export const tips={
 keep_in_ram:"QTIP 与 EntroPack 可用。生成后保留内存中的专家权重，直到关闭此项再生成或重启。",goal:"选择建议的侧重点。点击应用后才会修改画布上的节点。",model_choice:"默认跟随主模型。选择其他本机模型仅供估算。",
 override_vram_gb:"0 使用实际显存。输入其他容量可预览建议，不会改变显卡容量。",
 override_ram_gb:"0 使用实际内存。输入其他容量仅用于模拟建议。",
 batch_size:"一次生成的视频条数。同一步内多条视频可以共享专家权重读取。",
 first_frame:"首帧模式下，使用所选图片作为视频开场。",guide_audio:"保留输入音频并据此生成画面，音频不足时由模型续写。",
 vae_name:"首帧编码使用的 Wan 2.2 VAE。",vae_config:"使用统一 VAE 加载器选择的编解码模型。",
 model:"选择 MAGI-2 主模型。",ram_gb:"0 为自动。正数固定缓存预算上限，内存不足时会下调。应用硬件建议保留手动值。",
 vram_preset:"选择显存预算。手动模式可进一步调整缓存和分批参数。",
 vram_cache_gb:"用于驻留权重的显存预算，不含推理工作区。",experts_per_batch:"每批处理的专家数量。较大值会增加显存需求。",
 token_chunk:"分块处理的 Token 数。减小可降低临时显存占用。",prefetch:"当前层计算时，提前准备后续层权重。",
 direct_io:"使用无缓冲磁盘读取，减少系统文件缓存压力。",fast_grouped_mm:"使用分组矩阵乘法处理专家计算。",
 model_path_override:"指定主模型路径。留空使用下拉列表。",progressive_experts_dir:"渐进量化使用的专家权重目录。",
 progressive_bpw:"每个权重平均占用的位数，仅用于渐进量化。",entropack_compute:"BF16 优先保留计算精度，INT8 优先速度。此项不改变磁盘权重量化版本。",
 lora_path_override:"可指定模型目录外的 LoRA 文件路径。",skip_layers:"auto 按文件决定。DMD2 v3/v4 默认跳过 0、1、38、39 层。none 表示不跳过。",
 first_step:"从第几步开始应用 LoRA，步数从 1 开始。",last_step:"应用 LoRA 的最后一步，0 表示持续到采样结束。",
 noise:"控制精修重绘幅度。训练值为 220，调低更接近原片。",text:"原始描述符合精修训练方式。复用采样器条件可省去一次文本编码。",
 size:"训练倍率下 896 × 512 对应 1920 × 1088。精确 2 倍会将宽高各翻倍。",one_step_lora:"选择 none 可关闭精修 LoRA，自动改用 5 步，耗时更长。",
 seed:"随机种子。固定种子便于对照不同参数。",control_after_generate:"生成结束后如何更新下一次的种子。",
 speed_mode:"EntroPack 的 Balanced、Fast、Turbo 均按 Exact 执行。mHC Cache 为实验选项，仅适用于单条、关闭渐进尺寸且不使用 LoRA 的 EntroPack，需 Euler 或 UniPC2 BH2。",
 grow:"先以较小尺寸采样，再逐级放大。需 Euler 或 UniPC2 BH2、magi2_shifted 和 Wan2.2 VAE。",
 sampler_name:"UniPC2 BH2 LogSNR 适合至少 8 步。少步数可选 shifted 或 Euler。",
 preview_step:"从指定步数开始预览，之后每两步更新一次。0 表示关闭。",spark_keep_percent:"预热结束后，Spark 精确读取的视频块占比。",show_simulations:"显示性能估算和瓶颈图表。模拟结果仅供参考。"
};
const menu={
 "Balanced (Recommended)":"均衡（推荐）","Fast 6 Steps (DMD2 LoRA)":"快速 6 步（DMD2 LoRA）","720p HD (1280x720)":"高清 720P（1280×720）",
 "Zero SSD Streaming (Max RAM)":"尽量全驻内存（减少读盘）","Auto (Recommend Best)":"跟随主模型","Auto (Detect GPU)":"自动检测显卡",
 "8-12 GB (Ultra Low VRAM)":"8–12 GB（极低显存）","16 GB (Low VRAM)":"16 GB（低显存）","24 GB (Balanced)":"24 GB（均衡）","32 GB (Fast)":"32 GB（速度优先）",
 Manual:"手动",Auto:"自动",Off:"关闭",Default:"默认",fixed:"固定",increment:"递增",decrement:"递减",randomize:"随机",
 "Same size (2x FPS only)":"原尺寸 · 仅帧率翻倍","2560 x 1440":"适配 1440P","3840 x 2160":"适配 4K",
 "Trained size (about 2.1x)":"训练倍率（约 2.1 倍）","Exactly 2x":"精确 2 倍","Plain prompt":"原始描述","Same as the Sampler":"复用采样器条件",
 "2 sizes":"两档尺寸","3 sizes":"三档尺寸",
 "BF16 (Exact)":"BF16 · 精度优先","INT8 (Fast)":"INT8 · 速度优先","Sol Sparse":"Sol 稀疏注意力",
 "1.60 bpw (Ternary 94GB, Fast)":"1.60 bpw（三值，94 GB，快速）","1.80 bpw (Ternary+2+4, Balanced)":"1.80 bpw（三值+2+4，均衡）",
 "2.0 bpw (2-bit Pure, 118GB)":"2.0 bpw（纯 2 位，118 GB）","2.25 bpw (2+4-bit Max Quality)":"2.25 bpw（2+4 位，质量优先）"
};
export function zh(x){
 if(typeof x!=="string")return x;
 return Object.hasOwn(menu,x)?menu[x]:x.replace("Ternary, low-end PC","三值量化，低配置").replace("Per-Expert","逐专家").replace(", exp)", "，实验版)");
}
const choices=new Set(["goal","model_choice","vram_preset","progressive_bpw","entropack_compute","size","text","control_after_generate","grow","attention_backend"]);
function localize(n){
 if(!scope.has(n.comfyClass||n.type))return;
 for(const s of [...n.inputs||[],...n.outputs||[]]){
  if(labels[s.name])s.label=labels[s.name];
 }
 for(const w of n.widgets||[]){
  if(labels[w.name])w.label=labels[w.name];
  if(tips[w.name])w.tooltip=tips[w.name];
  if((n.comfyClass||n.type)==="MAGI2Refiner"){
   const hint={enabled:"关闭时直接传递原片。",seconds_at_once:"0 自动。长片可指定每段秒数，实际切分会对齐并重叠。",picture_parts:"0 自动，1 强制整帧，2 及以上分块。",steps:"0 自动。有单步 LoRA 用 1 步，选择 none 用 5 步。",guidance:"0 自动，手动至少为 1。大于 1 每步计算两次。",shift:"0 自动，多步时使用，默认 5。",negative_prompt:"引导强度大于 1 时生效，留空使用上游默认词。"}[w.name];
   if(hint)w.tooltip=hint;
   if(w.name==="steps")w.label="精修步数（0 自动）";
   if(w.name==="one_step_lora")w.options.getOptionLabel=x=>x==="none"?"不使用 LoRA · 多步":x;
  }
  if(choices.has(w.name)&&w.type==="combo")w.options.getOptionLabel=zh;
  if(w.type==="toggle"&&labels[w.name])Object.assign(w.options,{on:"开启",off:"关闭"});
 }
}
app.registerExtension({name:"Amiaomiao.Studio.Zh",nodeCreated:localize,loadedGraphNode:localize});

export function advice(s){
 return String(s)
 .replace("Current (live)","当前实测").replace("All experts in RAM","专家权重全部驻留内存")
 .replace("Measured over the layers","按各层实测")
 .replace(/The card waited ([\d.]+)s for the disk/,"显卡等待读盘 $1 秒")
 .replace("A smaller model: less to read, less detail","较小模型可减少读取量，但会损失部分细节")
 .replace("No waiting for the disk","无需等待读盘").replace(/ \(needs about (\d+) GB\)/,"（约需 $1 GB）")
 .replace("The first step is the slowest, it also fills the RAM. ","首步需要填充内存缓存，通常最慢。")
 .replace("The first step is the slowest.","首步通常最慢。")
 .replace(/The card waited for the disk (\d+)% of this step\..+/,"本步有 $1% 的时间在等待读盘。降低模型位宽或增加内存可能有帮助。")
 .replace(/The card is the limit, and attention.+/,"显卡计算受限。长视频可尝试 Spark，并用 Kitchen Attention 预热。")
 .replace(/The card is the limit, not the disk.+/,"显卡计算受限。可尝试降低帧率、缩短时长或降低分辨率。")
 .replace("All in RAM: fast after step 1","全部驻留内存，首步后加速")
 .replace(/About (\d+)% in RAM, the rest from the SSD/,"约 $1% 驻留内存，其余从 SSD 读取")
 .replace("Reads from the SSD in every step","每步从 SSD 读取")
 .replace(/Recommended folder '(.+)' not detected locally \(found: (.+)\)\./,"未找到推荐目录 $1，已检测到 $2")
 .replace("No MAGI-2 checkpoint found yet. Run: ","未找到 MAGI-2 权重。下载命令为 ")
 .replace("Missing Qwen3.5-27B text encoder in models/text_encoders/.","models/text_encoders/ 缺少 Qwen3.5-27B 文本编码器。")
 .replace("Missing TurboVAED and/or EAR_VAE in models/vae/.","请检查 models/vae/ 中的 TurboVAED 和 EAR_VAE 是否齐全。")
 .replace(/6 steps need the DMD2 LoRA,.+/,"6 步方案需要 DMD2 LoRA。未找到文件，可选择均衡方案，使用 8 步并关闭 LoRA。")
 .replace(/1280x720 on <12 GB VRAM.+/,"显存低于 12 GB 时，1280×720 可能较慢或显存不足。建议 640×352 或 896×512。")
 .replace(/This video needs about (.+) GB on the card\. At (.+), about (.+) s fit\./,"预计需要 $1 GB 显存。$2 下预计可生成约 $3 秒。")
 .replace(/Low free disk \((.+) GiB\) for (.+) \+ ~20 GiB aux models\./,"磁盘仅余 $1 GiB，可能不足以存放 $2 及约 20 GiB 的辅助模型。")
 .replace(/The disk with the models reads (.+) GB\/s\..+/,"模型盘读取速度为 $1 GB/s，使用 NVMe SSD 可能缩短每步耗时。")
 .replace(/Ternary has less fine detail\..+/,"三值量化细节较少。硬件顾问建议尝试 QTIP-1.5-Mix（105 GiB）。")
 .replace(/W4A8 int \(~256 GiB\) cannot fit 100% in (.+) GiB RAM.+/,"考虑系统和激活值占用，$1 GiB 内存无法容纳完整 W4A8 模型。可考虑 QTIP 2-bit。");
}
