# 验收项对照表

每条验收项（AC）对应的实现位置、单测用例、运行截图与核对方式如下。测试原始输出见同目录 `vitest.log`（35 条全部通过），类型检查见 `typecheck.log`，构建见 `build.log`。

## AC1 六层漏斗：数量、层间转化率、平均停留天数，数量逐层不增

- 实现：`src/lib/stages.ts` 定义六层与口径；`src/lib/funnel.ts` 的 `buildFunnel` 聚合，每次聚合后调用 `assertMonotonic` 校验数量非负且逐层不增，违反时抛 `FunnelInvariantError`（`code: "FUNNEL_NOT_MONOTONIC"`），页面转为报错态；`src/components/FunnelBoard.tsx` 渲染
- 单测：
  - 真实数据集在任一季度、月份、维度分组下数量逐层不增
  - 每层数量等于已到达该层的线索条数
  - 「六层数量由线索状态派生（独立复算）」：用例内不调用漏斗统计函数，直接用 `LEADS` 原始数组按 `createdAt` 区间与 `status` 过滤、按 `lead.id` 去重计数，再与 `buildFunnel` 的逐层输出逐层相等（本季度 48 条 → 48/39/35/20/13/7）
  - 同一组用例断言第 k+1 层的线索 id 集合是第 k 层的子集，说明单调来自过滤集合的包含关系而非事后修正
  - 同一派生规则在本月区间（2026-12-01 至 2026-12-10，8 条）同样成立
  - 断言函数对乱序、负数与层数不符的输入抛错
  - 渲染六层，数量逐层不增，并显示转化率与平均停留天数
- 截图：`docs/screens/01-funnel-default.png`（48/39/35/20/13/7，转化 100.0/81.3/89.7/57.1/65.0/53.8，停留 8.6/10.7/10.3/9.5/10.4/6.0 天）
- 核对：`layer-0-count` 到 `layer-5-count` 依次读取，确认非增；`unit-note` 说明断言机制

## AC2 对比上一周期：两期数值与差值与百分比

- 实现：`previousPeriod(range, preset)` 三分支返回 `{ previous, mode, periodEnd, partial }`；本月对上一自然月、本季度对上一自然季度、自定义对等长前移窗口。`buildFunnel` 接收 `compare` 与 `previousCohort`，逐层输出 `previousCount`、`previousConversion`、`previousDwell`、`countDelta`、`countDeltaPct`、`conversionDeltaPp`、`dwellDeltaDays`；`previousPeriodNote` 生成固定说明，`FunnelBoard` 在开关开启时渲染「数量 / 转化率 / 平均停留」三行两期对比表
- 单测：
  - 自然周期三支：本月=2026-11-01..11-30、本季度=2026-07-01..09-30、自定义 2026-11-01..11-30=2026-10-02..10-31
  - 对比说明含「季度至今」「上一自然季度全量」「差值含时间进度差异」
  - 按上期基数计算绝对差、百分比与转化率百分点差
  - 关闭对比时不返回上期数值
  - 上期为零时百分比差为 null，绝对差仍可计算
  - 开启后每层显示数量、转化率、停留三组两期数值与差值
- 截图：`docs/screens/02-compare.png`（表头 本期(季度至今) / 对比期(上一自然季度 07-01~09-30)；首层 数量 48 / 67 / -19（-28.4%）、转化率 100.0% / 100.0% / +0.0pp、平均停留 8.6 天 / 47.2 天 / -38.6 天；第二层 数量 39 / 54 / -15（-27.8%）、转化率 81.3% / 80.6% / +0.7pp）
- 核对：`compare-head`、`layer-0-count-current`、`layer-0-count-prev`、`layer-0-delta`（负值带 `delta-down` 样式）、`layer-1-conv-current`、`layer-1-conv-prev`、`layer-1-dwell-current`、`layer-1-dwell-prev`

## AC3 点击层下钻抽屉与线索详情

- 实现：`App.tsx` 记录 `drawerStage`，`leadsAtStage` 过滤该层线索并按进入日期倒序；`DrillDrawer.tsx` 用 TDesign Drawer 展示线索名称、负责人、进入该层日期、停留天数，每行可跳转；`LeadDetailView.tsx` 是原型内的线索详情页，可返回
- 单测：
  - 只返回已到达该层的线索并按进入日期倒序
  - 分组过滤后下钻只包含该组成员
  - 点击层打开抽屉，行数等于该层数量并含负责人、进入日期与停留天数
  - 抽屉行可进入线索详情页并返回漏斗
  - 切换到分组后下钻只包含该组线索
- 截图：`03-drill-drawer.png`（35 行，首行 启垧数字 LD-0238 / 陈骏 / 2026-12-09 / 1 天）、`04-lead-detail.png`（详情页与阶段轨迹）
- 核对：`drill-row` 数量、`drill-title`、`detail-name`、`detail-back`

## AC4 三种状态：空态、样本不足、报错态

- 实现：`src/lib/funnel.ts` 的 `SAMPLE_THRESHOLD = 10` 与 `insufficientSample`；`StateFrames.tsx` 的 `EmptyState`、`ErrorState`、`LoadingState`；`FilterBar` 的演示状态按钮用于切换加载与报错
- 单测：
  - 线索数低于 10 时标记样本不足
  - 空集返回空态标记且各层数量为零
  - 本月仅 8 条线索时显示样本不足提示
  - 自定义到没有线索的区间时显示整页空态并可回到本季度
  - 报错态显示错误信息，重试后回到漏斗
  - 加载态显示加载提示
- 截图：`05-sample-insufficient.png`（8 条 + 黄色提示条）、`06-empty.png`（所选时间范围暂无线索）、`07-error.png`（漏斗数据加载失败 + 重试）、`08-loading.png`（加载中）
- 核对：`sample-banner`、`state-empty`、`state-error`、`error-message`、`state-loading`

## 附加要求：维度切换、角色权限、时间范围、流失原因、口径悬浮

| 要求 | 实现 | 证据 |
| --- | --- | --- |
| 按来源渠道 / 意向空间类型 / 业务员切换 | `summarizeGroups` + `FilterBar` 维度段选 | `09-space-type.png`；单测「维度切换到意向空间类型后分组与上下文同步变化」 |
| 业务员只能看自己、主管看团队 | `scopeByRole`、`SELF_OWNER`、维度锁定 | `10-salesperson-owner.png`（7 条、仅本人数据）；单测「业务员角色只能看本人数据，业务员维度锁定为本人」「业务员只能看到本人线索，主管看到团队」 |
| 本月 / 本季度 / 自定义 | `resolveRange`、`monthRange`、`quarterRange`、`previousPeriod` | 05 / 06 截图；单测覆盖区间与三分支对比口径 |
| 流失原因分布条形图 | `computeLossReasons` + `LossReasons.tsx` | 01 截图右侧卡片；单测「五种流失原因固定返回，占比合计为 100%」 |
| 悬浮显示计算口径 | 层名按钮的 `onMouseEnter` / `onFocus` 与 `calc-tip` | 单测「悬浮层名显示该层计算口径」 |
| 六层数字可脱离前端复现 | `scripts/recompute_numbers.py`（与 TS 同源同口径的纯标准库复刻） | `docs/checks/numbers.txt`：48/39/35/20/13/7 与对比期 67/54/44/23/14/5，三项指标两期数值，三分支区间与 12 项断言均 OK |
| 参考日不随系统时间漂移 | `resolveReferenceDate` 取 min(今天, 数据截止日 2026-12-10)，页面顶部与页脚固定展示「数据截至 2026-12-10（演示数据）」 | 单测「系统时间到 2027-03-01 时仍显示数据截至 2026-12-10（演示数据）」：断言截止日文案、默认区间 2026-10-01 至 2026-12-10、六层 48/39/35/20/13/7 与本月 8 条均不变 |

## 复跑方式

```bash
npm install
npm test                 # 35 条：逻辑 22 + 界面 13
npm run typecheck
npm run build            # 产出 dist/index.html 与 prototype/index.html，两者均双击可用
python scripts/recompute_numbers.py  # 纯标准库重算六层数量，输出到 docs/checks/numbers.txt
```

截图复跑需要 Node 侧构建产物与浏览器自动化环境，原型本身不依赖截图；`docs/screens/README.md` 已给出每张截图的元素选择器与期望文本，可在任意浏览器控制台逐条复核。
