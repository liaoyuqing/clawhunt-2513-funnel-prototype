import type { Channel, Lead, LossReason, OwnerName, SpaceType } from "../lib/types";
import { addDays, daysBetween, daysInMonth, dayIndex, DATA_MAX_DATE } from "../lib/date";
import { STAGE_STATUS } from "../lib/stages";

/** 确定性伪随机：同一份种子在任何机器、任何时间都生成同一批虚构线索。 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, items: readonly T[], weights: readonly number[]): T {
  const total = weights.reduce((sum, value) => sum + value, 0);
  let point = rand() * total;
  for (let index = 0; index < items.length; index += 1) {
    point -= weights[index];
    if (point <= 0) return items[index];
  }
  return items[items.length - 1];
}

const MONTH_COUNTS = [18, 20, 22, 19, 24, 26, 22, 20, 25, 24, 16, 8];

/** 进入下一层所需的最短自然日，避免刚创建的线索直接出现在深层。 */
const STAGE_MIN_AGE = [0, 2, 4, 9, 14, 22];
/** 逐层推进概率，用来拟合接近真实的漏斗形状。 */
const STAGE_PROB = [1, 0.72, 0.86, 0.58, 0.62, 0.5];
/** 层间典型间隔天数，用于生成进入各层的日期。 */
const STAGE_GAP = [0, 3, 4, 8, 7, 12];

const CHANNELS: Channel[] = ["行业展会", "商会推荐", "官网表单", "老会员转介", "公众号", "陌生拜访"];
const CHANNEL_WEIGHTS = [0.22, 0.18, 0.2, 0.15, 0.15, 0.1];

const SPACE_TYPES: SpaceType[] = ["独立办公室", "联合工位", "会议活动空间", "展厅", "整层定制"];
const SPACE_WEIGHTS = [0.3, 0.24, 0.18, 0.12, 0.16];

const OWNERS: OwnerName[] = ["张岚", "陈骏", "李萌", "周恺", "许妍", "杜衡"];
const OWNER_WEIGHTS = [0.22, 0.2, 0.18, 0.16, 0.13, 0.11];

const LOSS_REASON_WEIGHTS: { reason: LossReason; weight: number }[] = [
  { reason: "无需求", weight: 0.3 },
  { reason: "预算不符", weight: 0.25 },
  { reason: "已选竞品", weight: 0.18 },
  { reason: "联系不上", weight: 0.2 },
  { reason: "其他", weight: 0.07 },
];

const NAME_PREFIX = [
  "青桁", "临岸", "和序", "百屿", "知野", "汇壤", "木锦", "星浦", "普兰", "恒屿", "新埠",
  "汐谷", "合叙", "南樟", "远砚", "拾光", "云脊", "启垧", "同衡", "疏影", "兰汀", "岑野",
];

const NAME_SUFFIX = [
  "科技", "文创", "咨询", "供应链", "设计", "能源", "医疗", "教育", "制造", "贸易", "数字", "材料",
];

const NOTE_POOL = [
  "关注南向采光与独立前台，计划春节前完成入驻。",
  "需要 30 人会议室与路演区，预算按季度结算。",
  "对会员资源对接服务感兴趣，希望先看活动排期。",
  "由老会员引荐，关注合同灵活度与扩租条款。",
  "正在比较两处场地，价格敏感，等待方案调整。",
  "希望包含工商注册地址与财税代办服务。",
  "意向整层定制，需现场勘测后出图。",
  "对接人更换，需重新确认需求与决策链。",
];

function buildLeadName(sequence: number): string {
  const prefix = NAME_PREFIX[sequence % NAME_PREFIX.length];
  const suffix = NAME_SUFFIX[Math.floor(sequence / NAME_PREFIX.length) % NAME_SUFFIX.length];
  return `${prefix}${suffix}`;
}

/** 生成 244 条覆盖 2026 年 1 月至 12 月的虚构线索。 */
export function generateLeads(): Lead[] {
  const rand = mulberry32(20261123);
  const leads: Lead[] = [];
  let sequence = 0;
  for (let month = 1; month <= 12; month += 1) {
    const total = MONTH_COUNTS[month - 1];
    const lastDay = month === 12 ? 10 : daysInMonth(2026, month);
    for (let index = 0; index < total; index += 1) {
      const day = 1 + Math.floor(rand() * lastDay);
      const created = `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const age = daysBetween(created, DATA_MAX_DATE);

      let stage = 0;
      for (let level = 1; level < 6; level += 1) {
        if (age < STAGE_MIN_AGE[level]) break;
        if (rand() >= STAGE_PROB[level]) break;
        stage = level;
      }

      const entered: string[] = [created];
      if (stage > 0) {
        const gaps: number[] = [];
        for (let level = 1; level <= stage; level += 1) {
          gaps.push(STAGE_GAP[level] * (0.7 + rand() * 0.6));
        }
        const gapTotal = gaps.reduce((sum, value) => sum + value, 0);
        const span = Math.max(stage, Math.round(age * 0.88));
        let cumulative = 0;
        for (let level = 1; level <= stage; level += 1) {
          cumulative += gaps[level - 1];
          let offset = Math.round((span * cumulative) / gapTotal);
          const previousOffset = dayIndex(entered[level - 1]) - dayIndex(created);
          if (offset <= previousOffset) offset = previousOffset + 1;
          if (offset > age) offset = age;
          if (offset < previousOffset) offset = previousOffset;
          entered.push(addDays(created, offset));
        }
      }

      let lostAt: string | null = null;
      let lostReason: LossReason | null = null;
      if (stage < 5 && rand() < 0.45) {
        const candidate = addDays(entered[stage], 2 + Math.floor(rand() * 12));
        lostAt = dayIndex(candidate) > dayIndex(DATA_MAX_DATE) ? DATA_MAX_DATE : candidate;
        const picked = pick(
          rand,
          LOSS_REASON_WEIGHTS.map((item) => item.reason),
          LOSS_REASON_WEIGHTS.map((item) => item.weight),
        );
        lostReason = picked;
      }

      leads.push({
        id: `LD-${String(sequence + 1).padStart(4, "0")}`,
        name: buildLeadName(sequence),
        owner: pick(rand, OWNERS, OWNER_WEIGHTS),
        channel: pick(rand, CHANNELS, CHANNEL_WEIGHTS),
        spaceType: pick(rand, SPACE_TYPES, SPACE_WEIGHTS),
        createdAt: created,
        // status 是线索的业务状态；漏斗六层数量直接按它过滤，不读取任何中间统计量。
        status: STAGE_STATUS[stage],
        stageEntered: entered,
        lostAt,
        lostReason,
        signedAt: stage === 5 ? entered[5] : null,
        note: NOTE_POOL[Math.floor(rand() * NOTE_POOL.length)],
      });
      sequence += 1;
    }
  }
  return leads;
}

/** 全量虚构数据集（模块加载时生成一次，确定性）。 */
export const LEADS: Lead[] = generateLeads();

export const TOTAL_LEADS = LEADS.length;
