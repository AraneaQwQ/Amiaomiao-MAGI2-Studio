# Amiaomiao MAGI2 Studio

> **许可与用途限制**  
> 本项目是基于 [Alisson 的 MAGI-2-ComfyUI](https://github.com/alisson-anjos/MAGI-2-ComfyUI) 的非官方修改版，免费提供给非商业用户。使用、再分发及商业用途受 [MAGI Model Community License Agreement](LICENSE) 约束，请先阅读第 III、IV、V.2 节和附件 1 的可接受使用政策。Copyright © 2026 SANDAI PTE. LIMITED. All rights reserved.  
> [NOTICE](NOTICE) · [修改清单](CHANGES.md) · [第三方许可说明](NOTICE.md)

在 ComfyUI 里用同一个素材库管理图片、视频和声音，切换首帧生成与全能参考。提示词编辑器可以引用已上场的素材。画面设置与采样分开，硬件顾问按本机模型给出缓存建议。

## [打开唯一示例 Studio.json](examples/Studio.json)

同一张画布可切换「只存原片」「只存精修」「同时保存」。默认同时保存，896 × 512、8 秒、12.5 FPS、8 步，主采样 DMD2 旁路。首次试跑请先改成「只存原片」和 3 秒。精修倍率统一在画面设置里选择，单独使用精修节点仍可调节。

## 主模型加载器

读取和缓存设置直接显示。灰色的手动值不会覆盖自动预设；要修改显存缓存、每批专家数或 Token 分块，请选择「手动」。EntroPack 使用独立读取路径，可调预读窗口。0 沿用原版自动策略，1～16 为固定块数，-1 为实验性自适应。窗口大小不改变读取线程数。

可选的 Sage + SOL 使用首尾 Sage、中间 SOL。仅用于单条 Exact、原生 UniPC 或标准 Euler、至少 3 步，关闭 LoRA、渐进分辨率、专家配置和续跑。需要断点保护时请使用其他兼容算法。更新插件后重启 ComfyUI 并刷新页面。

## 安装

需要已能运行的 ComfyUI 和配套的 Python 环境。本仓库不附启动器、Python 环境或生成模型。请先备份工作流。同一实例只启用一份 MAGI-2-ComfyUI 系列插件，避免同名节点和路由冲突。

在 ComfyUI 根目录运行以下命令。请将 python 换成实际启动 ComfyUI 的解释器，先核对 requirements.txt 中的版本限制，尤其是 comfy-kitchen，避免改动正在使用的共享环境。

```sh
git clone https://github.com/AraneaQwQ/Amiaomiao-MAGI2-Studio.git custom_nodes/Amiaomiao-MAGI2-Studio
python -m pip install -r custom_nodes/Amiaomiao-MAGI2-Studio/requirements.txt
```

1. 重启 ComfyUI，将 examples 里的 Studio.json 拖到画布，先看左侧安装指南。可以只打开查看，无需提交任务。
2. 按清单从[魔搭模型库](https://modelscope.cn/models/Alissonerdx/MAGI-2-ComfyUI)下载所需文件。普通 EntroPack 3.4b 主模型目录需有 41 个分片和 1 个索引。还需要文本编码器、分词器、视频 VAE、音频 VAE 和音频统计文件。只跑原片可暂缓下载精修模型。
3. 重启后打开 Studio.json，添加一张参考图，确认主模型和 VAE。建议先用短边 352、3 秒、12.5 FPS、8 步，保持 DMD2 旁路。输出在 ComfyUI/output 下。
4. 精修推荐 12.5 → 25 FPS，25 → 50 FPS 属于非训练档。可选训练倍率、精确 2 倍、原尺寸补帧、适配 1440P 或 4K。分段和分块默认自动。精修步数为 0 时，单步 LoRA 用 1 步，选择 none 用 5 步并启用引导，耗时会增加。先测试短片，确认显存和内存余量后再增加时长。

## 恢复解码

如果采样完成后解码失败，请保留 output/magi2_saved 中的 .magi2.pt 文件。修好路径后，用 Load Saved Clip 连接解码节点的 samples 输入，保留 VAE 和保存链路，只运行目标输出。仅加载自己生成或信任的存档。

本版兼容直接选择 ear_vae.pyt 和包含 pretrained_weight/ear_vae_44k.pyt 的原版目录。已在 Windows 环境验证音频单文件和目录两种读取方式。不同 GPU、驱动和依赖组合仍需自行测试。
