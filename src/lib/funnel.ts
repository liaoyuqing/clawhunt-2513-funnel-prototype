import type { DateRange, DimensionKey, Lead, LossReason, Role } from "./types";
import { daysBetween, dayIndex, inRange } from "./date";
import { LOSS_REASONS, SAMPLE_THRESHOLD, STAGES, STAGE_STATUS, STAGE_TOTAL } from "./stages";

export class FunnelInvariantError extends Error {
  readonly code = "FUNNEL_NOT_MONOTONIC";
  readonly counts: number[];
  constructor(message: string, counts: number[]) {
    super(message);
    this.name = "FunnelInvariantError";
    this.counts = counts;
  }
}

export interface StageMetric {
  index: number;
  key: string;
  name: string;
  definition: string;
  dwellNote: string;
  count: number;
  /** 层间转化率（%）；首层为 100。 */
  conversion: number | null;
  dwellDays: number | null;
  previousCount: number | null;
  previousConversion: number | null;
  previousDwell: number | null;
  countDelta: number | null;
  countDeltaPct: number | null;
  conversionDeltaPp: number | null;
  dwellDeltaDays: number | null;
}

export interface FunnelData {
  stages: StageMetric[];
  cohortSize: number;
  previousCohortSize: number | null;
  insufficientSample: boolean;
  empty: boolean;
  compare: boolean;
}

/** 线索的业务状态序号（0 线索 … 5 已签约）；status 是线索表里的业务字段。 */
export function statusIndex(lead: Lead): number {
  return STAGE_STATUS.indexOf(lead.status);
}

/** 第 stage 层的成员判定：线索状态已达到该层。 */
export function reachesStage(lead: Lead, stage: number): boolean {
  return statusIndex(lead) >= stage;
}

/**
 * 时间区间过滤：漏斗只统计 createdAt 落在所选区间内的线索。
 * 这是“244 条 → 区间内 N 条”的唯一入口，与 status 过滤一起构成漏斗的派生链。
 */
export function cohortInRange(leads: Lead[], range: DateRange): Lead[] {
  return leads.filter((lead) => inRange(lead.createdAt, range));
}

/**
 * 单层数量 = 按 status 过滤后 count(distinct lead)：
 * 状态未达到该层的线索不计入；即使同一线索出现多条记录，也只按 lead.id 计一次。
 */
export function countDistinctLeadsAtStage(leads: Lead[], stage: number): number {
  const ids = new Set<string>();
  for (const lead of leads) {
    if (reachesStage(lead, stage)) ids.add(lead.id);
  }
  return ids.size;
}

/** 某条线索在第 stage 层的停留天数：进入下一层或流失或截至参考日。 */
export function leadDwellDays(lead: Lead, stage: number, reference: string): number | null {
  if (statusIndex(lead) < stage) return null;
  const entered = lead.stageEntered[stage];
  if (!entered) return null;
  const next = lead.stageEntered[stage + 1] ?? lead.lostAt ?? reference;
  return Math.max(0, daysBetween(entered, next));
}

export function averageDwellDays(leads: Lead[], stage: number, reference: string): number | null {
  let sum = 0;
  let total = 0;
  for (const lead of leads) {
    const value = leadDwellDays(lead, stage, reference);
    if (value === null) continue;
    sum += value;
    total += 1;
  }
  if (total === 0) return null;
  return Math.round((sum / total) * 10) / 10;
}

/** 核心不变量：数量逐层不增。任一维度、任一时间窗都必须满足。 */
export function assertMonotonic(counts: number[], label = "funnel"): void {
  if (counts.length !== STAGE_TOTAL) {
    throw new FunnelInvariantError(`${label}: 期望 ${STAGE_TOTAL} 层，实际 ${counts.length} 层`, counts);
  }
  if (counts.some((value) => value < 0)) {
    throw new FunnelInvariantError(`${label}: 出现负数`, counts);
  }
  for (let index = 1; index < counts.length; index += 1) {
    if (counts[index] > counts[index - 1]) {
      throw new FunnelInvariantError(
        `${label}: 第 ${index + 1} 层数量 ${counts[index]} 大于上一层 ${counts[index - 1]}`,
        counts,
      );
    }
  }
}

function toConversion(count: number, previous: number): number | null {
  if (previous === 0) return null;
  return (count / previous) * 100;
}

export interface BuildOptions {
  reference: string;
  compare: boolean;
  previousCohort?: Lead[] | null;
  label?: string;
}

export function buildFunnel(cohort: Lead[], options: BuildOptions): FunnelData {
  const compare = options.compare;
  const previousCohort = options.previousCohort ?? null;
  // 六层数量从线索状态派生，不接受外部传入的“各层数字”。
  const counts = STAGES.map((_, index) => countDistinctLeadsAtStage(cohort, index));
  assertMonotonic(counts, options.label ?? "cohort");

  const previousCounts =
    compare && previousCohort
      ? STAGES.map((_, index) => countDistinctLeadsAtStage(previousCohort, index))
      : null;
  if (previousCounts) assertMonotonic(previousCounts, `${options.label ?? "cohort"}-previous`);

  const stages: StageMetric[] = STAGES.map((stage, index) => {
    const count = counts[index];
    const conversion = index === 0 ? 100 : toConversion(count, counts[index - 1]);
    const previousCount = previousCounts ? previousCounts[index] : null;
    const previousConversion =
      previousCounts === null
        ? null
        : index === 0
          ? 100
          : toConversion(previousCounts[index], previousCounts[index - 1]);
    const countDelta = previousCount === null ? null : count - previousCount;
    const countDeltaPct = previousCount ? ((count - previousCount) / previousCount) * 100 : null;
    const conversionDeltaPp =
      previousConversion === null || conversion === null ? null : conversion - previousConversion;
    const dwell = averageDwellDays(cohort, index, options.reference);
    const previousDwell = previousCohort ? averageDwellDays(previousCohort, index, options.reference) : null;
    return {
      index,
      key: stage.key,
      name: stage.name,
      definition: stage.definition,
      dwellNote: stage.dwell,
      count,
      conversion,
      dwellDays: dwell,
      previousCount,
      previousConversion,
      previousDwell,
      countDelta,
      countDeltaPct,
      conversionDeltaPp,
      dwellDeltaDays: dwell !== null && previousDwell !== null ? Math.round((dwell - previousDwell) * 10) / 10 : null,
    };
  });

  return {
    stages,
    cohortSize: counts[0],
    previousCohortSize: previousCounts ? previousCounts[0] : null,
    insufficientSample: counts[0] < SAMPLE_THRESHOLD,
    empty: counts[0] === 0,
    compare,
  };
}

/** 该层线索明细，按进入该层日期倒序；用于下钻抽屉。 */
export function leadsAtStage(leads: Lead[], stage: number): Lead[] {
  return leads
    .filter((lead) => reachesStage(lead, stage))
    .slice()
    .sort((a, b) => {
      const diff = dayIndex(b.stageEntered[stage]) - dayIndex(a.stageEntered[stage]);
      return diff !== 0 ? diff : a.name.localeCompare(b.name, "zh-Hans-CN");
    });
}

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  channel: "来源渠道",
  spaceType: "意向空间类型",
  owner: "业务员",
};

export function groupKeyOf(lead: Lead, dimension: DimensionKey): string {
  return String(lead[dimension]);
}

export function applyGroup(leads: Lead[], dimension: DimensionKey, group: string): Lead[] {
  if (group === "all") return leads;
  return leads.filter((lead) => groupKeyOf(lead, dimension) === group);
}

export interface GroupSummary {
  key: string;
  total: number;
  counts: number[];
  signed: number;
  overallConversion: number | null;
  averageDwell: number | null;
}

export function summarizeGroups(
  leads: Lead[],
  dimension: DimensionKey,
  reference: string,
  options: { owners?: string[]; allow?: Set<string> } = {},
): GroupSummary[] {
  const allow = options.allow;
  const buckets = new Map<string, Lead[]>();
  for (const lead of leads) {
    const key = groupKeyOf(lead, dimension);
    if (allow && !allow.has(key)) continue;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(lead);
    else buckets.set(key, [lead]);
  }
  return [...buckets.entries()]
    .map(([key, items]) => {
      const counts = STAGES.map((_, index) => countDistinctLeadsAtStage(items, index));
      assertMonotonic(counts, `group:${key}`);
      const signed = counts[STAGE_TOTAL - 1];
      return {
        key,
        total: counts[0],
        counts,
        signed,
        overallConversion: counts[0] > 0 ? (signed / counts[0]) * 100 : null,
        averageDwell: averageDwellDays(items, 0, reference),
      };
    })
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key, "zh-Hans-CN"));
}

export interface LossReasonRow {
  reason: LossReason;
  count: number;
  share: number;
}

export function computeLossReasons(leads: Lead[]): LossReasonRow[] {
  const counts = new Map<LossReason, number>();
  let lost = 0;
  for (const lead of leads) {
    if (!lead.lostReason) continue;
    lost += 1;
    counts.set(lead.lostReason, (counts.get(lead.lostReason) ?? 0) + 1);
  }
  return LOSS_REASONS.map((reason) => {
    const count = counts.get(reason) ?? 0;
    return { reason, count, share: lost > 0 ? (count / lost) * 100 : 0 };
  }).sort((a, b) => b.count - a.count || LOSS_REASONS.indexOf(a.reason) - LOSS_REASONS.indexOf(b.reason));
}

export function lossTotal(rows: LossReasonRow[]): number {
  return rows.reduce((sum, row) => sum + row.count, 0);
}

export interface DataScope {
  role: Role;
  dimension: DimensionKey;
  group: string;
  range: { start: string; end: string };
  reference: string;
  compare: boolean;
}
