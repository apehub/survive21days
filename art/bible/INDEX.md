# 生存21天 · 美术母版工作台

**[盐湾林场三维样板](../prompts/yard-3d.md)｜只允许本机 Blender 脚本试制及 Three.js 交互审查，未批准批产、发布或外部生成。** `control.json` 的 `local3D` 仅管本地建模，旧 `permissions` 仅管生成模型。 这是制作与审核约定，不是自动执行工具。先读 [工程约束](../../AGENTS.md)。

| 现在要做什么 | 打开 | 何时结束 |
|---|---|---|
| 选择画面方向 | [同场景选型卡](direction.md) · [历史判断](../references/rejected/decisions.md) | 用户指出保留与排除的视觉特征 |
| 登记视觉基准 | [控制表](control.json) · [镜头](camera.json) · [比例](scale.json) · [用色](palette.json) · [光照](lighting.json) | 已确认字段有依据，未确认保留 null |
| 设计新资产 | [分类规则](rules/categories.md) · [资产卡](../templates/asset.json) | 明确继承项、变化项及用途 |
| 准备生产 | [提示词配方](../prompts/recipe.md) | 初稿、优化稿与修订说明齐全，生成能力已核实 |
| 验收与入库 | [样板协议](../golden/approval.md) · [验收表](../review/checklist.md) · [登记簿](../manifest.json) | 决策、依据和版本可追溯 |

## 谁说了算

- 用户确定方向并批准黄金样板。控制表记录生产许可；登记簿保存已登记资产与历史版本。文字、图片、配置冲突时暂停，列出差异，不能选择更宽松者。
- `null` 是未知，不能当成默认值或通配符；空列表代表尚无记录。技术格式版本不代表风格已发布。配置须先复制到候选版本再修改，批准时保留原快照。
- 继承顺序：项目共用规则 → 题材包 → 类别 → 单项差异。下层只能填允许变化的字段；不能改镜头、单位比例或生成权限。新题材单独绑定样板，不继承丧尸外观。
- 外部资料只作观察笔记，现有图片留在 `searched-images/`，新来源登记在 `art/references/external/`。不得作为生产母图。原件进 `art/source/`；待审进 `art/review/`；通过后归档到 `art/approved/`；仅发布件进入 `public/assets/`。`tools/art-playground/` 仅预留，当前没有运行程序。

当前验收：[同场昼夜](../review/pump-station.md)与[工人连续动作](../review/worker-motion.md)。
