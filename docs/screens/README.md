# 运行截图与 DOM 对照

截图由 Playwright（Chromium，视口 1440×1000）在 `npm run build` + `npm run preview` 的构建产物上实际点击生成；`11-file-protocol.png` 直接打开 `dist/index.html`，`12-prototype-file.png` 直接打开仓库内已提交的 `prototype/index.html`，两者都是 file:// 协议。所有数字来自页面实际渲染，未手工修改。

| 截图 | 覆盖 | 操作路径 |
| --- | --- | --- |
| `01-funnel-default.png` | AC1 | 打开页面，保持默认：主管、来源渠道、全部、本季度 |
| `02-compare.png` | AC2 | 打开「对比上一周期」开关 |
| `03-drill-drawer.png` | AC3 | 点「已联系」层名，抽屉滑出 |
| `04-lead-detail.png` | AC3 | 抽屉第一行点「查看详情」 |
| `05-sample-insufficient.png` | AC4（样本不足） | 时间范围切「本月」 |
| `06-empty.png` | AC4（空态） | 自定义区间改为 2027-01-01 至 2027-01-31 |
| `07-error.png` | AC4（报错） | 原型状态切「报错」 |
| `08-loading.png` | 附加（加载） | 原型状态切「加载中」 |
| `09-space-type.png` | 维度切换 | 统计维度切「意向空间类型」 |
| `10-salesperson-owner.png` | 角色权限 | 身份切「业务员（本人）」，维度切「业务员」 |
| `11-file-protocol.png` | 产物形态 | 直接打开构建后的 `dist/index.html` |
| `12-prototype-file.png` | 交付物形态 | file:// 直接打开仓库内已提交的 `prototype/index.html`（未构建、未起服务） |

## DOM 对照表（选择器 → 期望文本 → 实测文本）

下表的选择器均为 `data-testid`，可在浏览器控制台用 `document.querySelector('[data-testid="…"]')` 复核。

### AC1 六层漏斗（01-funnel-default.png）

| 选择器 | 期望 | 实测 |
| --- | --- | --- |
| `layer-0-count` … `layer-5-count` | 六层数量逐层不增，本季度为 48/39/35/20/13/7 | 48、39、35、20、13、7，单调不增 |
| `layer-0-conversion` … `layer-5-conversion` | 层间转化率，首层 100% | 100.0%、81.3%、89.7%、57.1%、65.0%、53.8% |
| `layer-0-dwell` … `layer-5-dwell` | 平均停留天数，形如「8.6 天」 | 8.6 天、10.7 天、10.3 天、9.5 天、10.4 天、6.0 天 |
| `funnel-summary` | 线索总数、签约数、全链路转化 | 线索 48 条 · 签约 7 条 · 全链路转化 14.6% |
| `funnel-board` 内层名 | 六层名称固定 | 线索、有效线索、已联系、已带看、报价中、已签约 |
| `unit-note` | 说明逐层不增由断言保证 | 数量逐层不增：每层只统计已到达该层的线索… |

### AC2 对比上一周期（02-compare.png）

| 选择器 | 期望 | 实测 |
| --- | --- | --- |
| `compare-note` | 季度至今与上一自然季度全量说明 | 当前区间为季度至今（2026-10-01 至 2026-12-10），对比区间为上一自然季度全量（2026-07-01 至 2026-09-30），差值含时间进度差异 |
| `compare-head` | 表头三列：本期、对比期、差值 | 指标 ｜ 本期(季度至今) ｜ 对比期(上一自然季度 07-01~09-30) ｜ 差值 |
| `layer-0-count-current` / `layer-0-count-prev` / `layer-0-delta` | 首层数量两期与差值 | 48 ｜ 67 ｜ -19（-28.4%） |
| `layer-0-conv-current` / `layer-0-conv-prev` / `layer-0-conv-delta` | 首层转化率两期与百分点差 | 100.0% ｜ 100.0% ｜ +0.0pp |
| `layer-0-dwell-current` / `layer-0-dwell-prev` / `layer-0-dwell-delta` | 首层平均停留两期与天数差 | 8.6 天 ｜ 47.2 天 ｜ -38.6 天 |
| `layer-1-count-current` / `layer-1-conv-current` / `layer-1-conv-prev` / `layer-1-conv-delta` | 第二层数量 39，转化率 81.3% 对 80.6% | 39 / 54 / -15（-27.8%）；81.3% / 80.6% / +0.7pp |
| `layer-4-count-current` / `layer-4-dwell-current` | 第五层负差值与停留 | 13 / 14 / -1（-7.1%）；10.4 天 / 19.7 天 / -9.3 天 |
| `layer-0-delta` | 负差值使用下降样式 | 元素含 `delta-down` 类，文本 -19（-28.4%） |

### AC3 下钻与详情（03、04）

| 选择器 | 期望 | 实测 |
| --- | --- | --- |
| `drill-title` | 层名 + 线索明细 | 已联系 · 线索明细 |
| `drill-context` | 维度、分组、区间与排序 | 来源渠道：全部 · 2026-10-01 至 2026-12-10 · 按进入该层日期倒序 |
| `drill-row` | 行数等于该层数量 35 | 35 行 |
| 首行文本 | 名称 + 编号 + 负责人 + 日期 + 停留 | 启垧数字 LD-0238、陈骏、2026-12-09、1 天 |
| 抽屉底部 | 条数与区间 | 共 35 条线索 · 2026-10-01 至 2026-12-10 |
| `lead-detail` | 点「查看详情」后出现 | 整页切换到线索详情 |
| `detail-name` | 线索名称 | 启垧数字 |
| `detail-dwell` | 当前层停留天数 | 1 天 |
| 线索档案 | 渠道与空间类型 | 来源渠道 行业展会、意向空间类型 展厅 |
| `detail-back` | 返回漏斗 | 回到六层漏斗视图 |

### AC4 三种状态（05、06、07）

| 选择器 | 期望 | 实测 |
| --- | --- | --- |
| `range-text`（本月） | 2026-12-01 至 2026-12-10 | 一致 |
| `sample-banner` | 样本不足提示 | 样本不足 10 条，转化率仅供参考 |
| `layer-0-count`（本月） | 8 | 8 |
| `state-empty` | 空态标题 | 所选时间范围暂无线索 |
| 空态按钮 | 回到本季度 | 点击后恢复漏斗 |
| `state-error` | 报错标题 | 漏斗数据加载失败 |
| `error-message` | 错误详情 | 原型模拟：漏斗聚合接口返回 500（sales/funnel 汇总失败），当前筛选条件下的数据未能加载。 |
| `error-retry` | 重试按钮 | 点击后回到漏斗视图 |
| `state-loading` | 加载提示 | 正在加载漏斗数据 |

### 维度与角色（09、10）

| 选择器 | 期望 | 实测 |
| --- | --- | --- |
| `funnel-context`（空间类型） | 含维度名 | 意向空间类型：全部 · 2026-10-01 至 2026-12-10 |
| `group-chip-独立办公室` | 空间类型分组存在 | 存在，切换后漏斗同步过滤 |
| `group-table` | 分组概览含各空间类型 | 表头为 意向空间类型、六层名称、总转化率 |
| `role-badge` | 业务员身份标记 | 仅本人数据 |
| `group-chip-张岚` | 业务员维度只有本人 | 存在；`group-chip-陈骏` 不存在 |
| `layer-0-count`（业务员） | 张岚本季度 7 条 | 7 |
| `funnel-summary`（业务员） | 签约 1 条 | 线索 7 条 · 签约 1 条 · 全链路转化 14.3% |

### 产物形态（11-file-protocol.png）

| 检查项 | 期望 | 实测 |
| --- | --- | --- |
| 打开方式 | file:// 直接打开 `dist/index.html` | 页面完整渲染 |
| 控制台错误 | 无 | 0 条 pageerror |
| `layer-0-count` | 48 | 48 |

### 仓库内单文件交付物（12-prototype-file.png）

在干净副本中不执行 `npm install`、不执行 `npm run build`，直接以 file:// 协议打开仓库自带的 `prototype/index.html`：

| 检查项 | 期望 | 实测 |
| --- | --- | --- |
| 打开方式 | file:// 直接打开 `prototype/index.html` | 页面完整渲染，无需任何本地服务 |
| 控制台错误 | 无 | 0 条 pageerror、0 条 console error/warning |
| `layer-0-count` … `layer-5-count` | 48 / 39 / 35 / 20 / 13 / 7 | 48 / 39 / 35 / 20 / 13 / 7 |
| `layer-0-conversion` … `layer-5-conversion` | 100.0% / 81.3% / 89.7% / 57.1% / 65.0% / 53.8% | 完全一致 |
| 外部请求 | 0 个脚本/样式外链 | `<script src=` 0 处、外部样式表 0 处 |
