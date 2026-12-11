import type { LeadStatus } from "./types";

/** 漏斗 6 层定义与计算口径；口径文案同时用于悬浮说明与文档。 */
export interface StageDefinition {
  key: string;
  name: string;
  definition: string;
  dwell: string;
}

export const STAGES: StageDefinition[] = [
  {
    key: "leads",
    name: "线索",
    definition: "所选期间内新建且仍在跟进的线索总数，按 created_at 落在区间统计。",
    dwell: "从线索创建到进入有效线索的天数；未进入的按截至参考日计算。",
  },
  {
    key: "valid",
    name: "有效线索",
    definition: "已补全企业信息、意向空间类型与面积区间，并经主管确认（validated_at 非空）。",
    dwell: "从确认有效到首次有效沟通的天数。",
  },
  {
    key: "contacted",
    name: "已联系",
    definition: "至少 1 次有效沟通记录：通话不少于 60 秒，或微信、邮件有实质回复。",
    dwell: "从首次有效沟通到完成首次带看的天数。",
  },
  {
    key: "viewed",
    name: "已带看",
    definition: "至少 1 条带看记录且结果已填写（到场、未到场、改期均算填写）。",
    dwell: "从首次带看到输出正式报价的天数。",
  },
  {
    key: "quoted",
    name: "报价中",
    definition: "已输出正式报价单（金额、期限、空间编号齐全），尚未签署合同。",
    dwell: "从输出报价到完成签约的天数。",
  },
  {
    key: "signed",
    name: "已签约",
    definition: "合同已盖章生效且首期款到账（signed_at 非空）。",
    dwell: "从签约到参考日的天数，仅用于观察签约后的跟进节奏。",
  },
];

export const STAGE_TOTAL = STAGES.length;

/**
 * 层级 → 线索业务状态：第 index 层对应的 status。
 * 漏斗数量由线索表里的 status 过滤得到，而不是由某一层数字倒推。
 */
export const STAGE_STATUS: LeadStatus[] = [
  "new",
  "valid",
  "contacted",
  "viewed",
  "quoted",
  "signed",
];

export const UNIT_NOTE =
  "数量逐层不增：每层只统计业务状态已达到该层的线索，按线索去重计数；状态集合逐层包含，因此单调是过滤的必然结果，断言只是兜底。";

/** 样本量阈值：低于该值时转化率只作参考。 */
export const SAMPLE_THRESHOLD = 10;

export const SAMPLE_HINT = `样本不足 ${SAMPLE_THRESHOLD} 条，转化率仅供参考`;

export const LOSS_REASONS = ["无需求", "预算不符", "已选竞品", "联系不上", "其他"] as const;
