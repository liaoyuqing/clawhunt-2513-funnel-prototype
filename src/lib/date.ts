/** 原型固定参考日：所有“截至今日”的口径都以它为准，保证截图与测试可复现。 */
export const REFERENCE_DATE = "2026-12-10";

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

export function monthRange(reference: string = REFERENCE_DATE): DateRange {
  const [year, month] = reference.split("-");
  return { start: `${year}-${month}-01`, end: reference };
}

export function quarterRange(reference: string = REFERENCE_DATE): DateRange {
  const [yearText, monthText] = reference.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { start: `${year}-${pad(firstMonth)}-01`, end: reference };
}

/** 与当前区间等长、紧邻其前的上一个区间。 */
export function previousRange(range: DateRange): DateRange {
  const length = daysBetween(range.start, range.end) + 1;
  return { start: addDays(range.start, -length), end: addDays(range.start, -1) };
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

import type { DateRange } from "./types";
