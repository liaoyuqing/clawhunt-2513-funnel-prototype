/** 演示数据起始日：生成器最早可能创建的线索日期，也是参考日的下界。 */
export const DATA_MIN_DATE = "2026-01-01";

/** 数据截止日：虚构线索 createdAt 的最大值，页面固定展示「数据截至 2026-12-10（演示数据）」。 */
export const DATA_MAX_DATE = "2026-12-10";

/** 兼容旧引用：演示参考日即数据截止日。 */
export const REFERENCE_DATE = DATA_MAX_DATE;

/** 取本地时区的 YYYY-MM-DD（不用 toISOString，避免 UTC 与本地跨日偏差）。 */
function localIsoDay(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * 运行期参考日 = min(今天, 数据截止日)，并夹在数据区间内。
 * 2026-12-10 之后运行仍然只统计演示数据，不会把 2026-12 误当成「本月至今」；
 * 本月至今 / 季度至今 / 对比区间一律相对这个参考日计算。
 */
export function resolveReferenceDate(now: Date = new Date()): string {
  const today = localIsoDay(now);
  if (today > DATA_MAX_DATE) return DATA_MAX_DATE;
  if (today < DATA_MIN_DATE) return DATA_MIN_DATE;
  return today;
}

const DAY_MS = 86400000;

export function dayIndex(iso: string): number {
  const parts = iso.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(parts[0], parts[1] - 1, parts[2]) / DAY_MS);
}

export function dayToIso(index: number): string {
  return new Date(index * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return dayToIso(dayIndex(iso) + days);
}

export function daysBetween(from: string, to: string): number {
  return dayIndex(to) - dayIndex(from);
}

export function inRange(iso: string, range: DateRange): boolean {
  const day = dayIndex(iso);
  return day >= dayIndex(range.start) && day <= dayIndex(range.end);
}

export function monthRange(reference: string = DATA_MAX_DATE): DateRange {
  const [year, month] = reference.split("-");
  return { start: `${year}-${month}-01`, end: reference };
}

export function quarterRange(reference: string = DATA_MAX_DATE): DateRange {
  const [yearText, monthText] = reference.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { start: `${year}-${pad(firstMonth)}-01`, end: reference };
}

/** 周期对比口径：自然月/自然季度对齐，自定义走等长前移。 */
export type PeriodMode = "natural_month" | "natural_quarter" | "custom_shift";

export interface PeriodComparison {
  previous: DateRange;
  mode: PeriodMode;
  /** 当前自然周期的完整结束日；partial 表示当前区间只统计到参考日。 */
  periodEnd: string;
  partial: boolean;
}

function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

function monthEnd(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  return addDays(monthStart(iso), daysInMonth(year, month) - 1);
}

function quarterStart(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const first = Math.floor((month - 1) / 3) * 3 + 1;
  return `${year}-${String(first).padStart(2, "0")}-01`;
}

function quarterEnd(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const endMonth = Number(quarterStart(iso).slice(5, 7)) + 2;
  const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  return `${year}-${String(endMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

export function previousPeriod(range: DateRange, preset: RangePreset): PeriodComparison {
  if (preset === "month") {
    const previousEnd = addDays(monthStart(range.end), -1);
    const periodEnd = monthEnd(range.end);
    return {
      previous: { start: monthStart(previousEnd), end: previousEnd },
      mode: "natural_month",
      periodEnd,
      partial: dayIndex(range.end) < dayIndex(periodEnd),
    };
  }
  if (preset === "quarter") {
    const previousEnd = addDays(quarterStart(range.end), -1);
    const periodEnd = quarterEnd(range.end);
    return {
      previous: { start: quarterStart(previousEnd), end: previousEnd },
      mode: "natural_quarter",
      periodEnd,
      partial: dayIndex(range.end) < dayIndex(periodEnd),
    };
  }
  const length = daysBetween(range.start, range.end) + 1;
  return {
    previous: { start: addDays(range.start, -length), end: addDays(range.end, -length) },
    mode: "custom_shift",
    periodEnd: range.end,
    partial: false,
  };
}

/** 对比说明：自然周期强调“全量”与时间进度差异，自定义强调等长前移。 */
export function previousPeriodNote(range: DateRange, comparison: PeriodComparison): string {
  const previous = formatRange(comparison.previous);
  if (comparison.mode === "natural_quarter") {
    const label = comparison.partial ? "季度至今" : "完整季度";
    return `当前区间为${label}（${formatRange(range)}），对比区间为上一自然季度全量（${previous}），差值含时间进度差异`;
  }
  if (comparison.mode === "natural_month") {
    const label = comparison.partial ? "本月至今" : "完整月";
    return `当前区间为${label}（${formatRange(range)}），对比区间为上一自然月全量（${previous}），差值含时间进度差异`;
  }
  return `对比区间为等长前移窗口（${previous}），窗口长度与所选区间一致`;
}

export function rangeLengthDays(range: DateRange): number {
  return daysBetween(range.start, range.end) + 1;
}

/** 当月天数，用于生成虚构数据。 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatRange(range: DateRange): string {
  return `${range.start} 至 ${range.end}`;
}

export function formatPercent(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatSigned(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

export function formatDeltaCount(value: number): string {
  if (value === 0) return "0";
  return value > 0 ? `+${value}` : String(value);
}

import type { DateRange, RangePreset } from "./types";
