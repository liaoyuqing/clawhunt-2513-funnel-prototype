#!/usr/bin/env python3
"""纯标准库复刻前端的数据生成与漏斗聚合，用于在正文之外独立核对六层数字。

与 src/data/leads.ts、src/lib/funnel.ts 同源同口径：同样的 mulberry32 种子推进、
同样的阶段推进概率与最短天数、同样的停留天数定义、同样的上一周期推导。
不依赖 node_modules，也不读取任何前端文件，只按同一规则重算一遍。

用法：python scripts/recompute_numbers.py
退出码：0 = 与 ac-checklist 记录一致；1 = 不一致（说明前后端口径已漂移）。
"""
import calendar
import math
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_FILE = ROOT / "docs" / "checks" / "numbers.txt"

REFERENCE_DATE = "2026-12-10"
SEED = 20261123

MONTH_COUNTS = [18, 20, 22, 19, 24, 26, 22, 20, 25, 24, 16, 8]
STAGE_MIN_AGE = [0, 2, 4, 9, 14, 22]
STAGE_PROB = [1, 0.72, 0.86, 0.58, 0.62, 0.5]
STAGE_GAP = [0, 3, 4, 8, 7, 12]

STAGE_NAMES = ["线索", "有效线索", "已联系", "已带看", "报价中", "已签约"]

CHANNELS = ["行业展会", "商会推荐", "官网表单", "老会员转介", "公众号", "陌生拜访"]
CHANNEL_WEIGHTS = [0.22, 0.18, 0.2, 0.15, 0.15, 0.1]
SPACE_TYPES = ["独立办公室", "联合工位", "会议活动空间", "展厅", "整层定制"]
SPACE_WEIGHTS = [0.3, 0.24, 0.18, 0.12, 0.16]
OWNERS = ["张岚", "陈骏", "李萌", "周恺", "许妍", "杜衡"]
OWNER_WEIGHTS = [0.22, 0.2, 0.18, 0.16, 0.13, 0.11]
LOSS_REASONS = ["无需求", "预算不符", "已选竞品", "联系不上", "其他"]
LOSS_WEIGHTS = [0.3, 0.25, 0.18, 0.2, 0.07]
NOTE_COUNT = 8

EXPECTED_COUNTS = [48, 39, 35, 20, 13, 7]
EXPECTED_PREVIOUS_COUNTS = [51, 40, 33, 17, 10, 4]


def js_round(value):
    """JS Math.round：正数等价于 floor(x + 0.5)，与 Python 的银行家舍入不同。"""
    return math.floor(value + 0.5)


def day_index(iso):
    year, month, day = (int(part) for part in iso.split("-"))
    return date(year, month, day).toordinal()


def iso_of(ordinal):
    return date.fromordinal(ordinal).isoformat()


def add_days(iso, days):
    return iso_of(day_index(iso) + days)


def days_between(start, end):
    return day_index(end) - day_index(start)


def mulberry32(seed):
    """与 leads.ts 的 mulberry32 逐位一致：全部运算按 32 位无符号取模。"""
    state = seed & 0xFFFFFFFF

    def rand():
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t = (t ^ ((t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return rand


def pick(rand, items, weights):
    total = sum(weights)
    point = rand() * total
    for index, weight in enumerate(weights):
        point -= weight
        if point <= 0:
            return items[index]
    return items[-1]


def last_day_of_month(year, month):
    return calendar.monthrange(year, month)[1]


def generate_leads():
    rand = mulberry32(SEED)
    leads = []
    for month in range(1, 13):
        total = MONTH_COUNTS[month - 1]
        last_day = 10 if month == 12 else last_day_of_month(2026, month)
        for _ in range(total):
            day = 1 + math.floor(rand() * last_day)
            created = "2026-%02d-%02d" % (month, day)
            age = days_between(created, REFERENCE_DATE)

            stage = 0
            for level in range(1, 6):
                if age < STAGE_MIN_AGE[level]:
                    break
                if rand() >= STAGE_PROB[level]:
                    break
                stage = level

            entered = [created]
            if stage > 0:
                gaps = []
                for level in range(1, stage + 1):
                    gaps.append(STAGE_GAP[level] * (0.7 + rand() * 0.6))
                gap_total = sum(gaps)
                span = max(stage, js_round(age * 0.88))
                cumulative = 0.0
                for level in range(1, stage + 1):
                    cumulative += gaps[level - 1]
                    offset = js_round((span * cumulative) / gap_total)
                    previous_offset = day_index(entered[level - 1]) - day_index(created)
                    if offset <= previous_offset:
                        offset = previous_offset + 1
                    if offset > age:
                        offset = age
                    if offset < previous_offset:
                        offset = previous_offset
                    entered.append(add_days(created, offset))

            lost_at = None
            lost_reason = None
            if stage < 5 and rand() < 0.45:
                candidate = add_days(entered[stage], 2 + math.floor(rand() * 12))
                lost_at = REFERENCE_DATE if day_index(candidate) > day_index(REFERENCE_DATE) else candidate
                lost_reason = pick(rand, LOSS_REASONS, LOSS_WEIGHTS)

            owner = pick(rand, OWNERS, OWNER_WEIGHTS)
            channel = pick(rand, CHANNELS, CHANNEL_WEIGHTS)
            space_type = pick(rand, SPACE_TYPES, SPACE_WEIGHTS)
            math.floor(rand() * NOTE_COUNT)

            leads.append({
                "created": created,
                "stage": stage,
                "entered": entered,
                "lost_at": lost_at,
                "lost_reason": lost_reason,
                "owner": owner,
                "channel": channel,
                "space_type": space_type,
            })
    return leads


def in_range(lead, start, end):
    return day_index(start) <= day_index(lead["created"]) <= day_index(end)


def count_at_stage(leads, stage):
    return sum(1 for lead in leads if lead["stage"] >= stage)


def lead_dwell_days(lead, stage):
    """进入下一层、或流失、或截至参考日；与 leadDwellDays 逐句一致。"""
    if lead["stage"] < stage:
        return None
    entered = lead["entered"][stage] if stage < len(lead["entered"]) else None
    if not entered:
        return None
    next_day = None
    if stage + 1 < len(lead["entered"]):
        next_day = lead["entered"][stage + 1]
    if next_day is None:
        next_day = lead["lost_at"] or REFERENCE_DATE
    return max(0, days_between(entered, next_day))


def average_dwell(leads, stage):
    values = [value for value in (lead_dwell_days(lead, stage) for lead in leads) if value is not None]
    if not values:
        return None
    return js_round((sum(values) / len(values)) * 10) / 10


def previous_range(start, end):
    length = days_between(start, end) + 1
    return add_days(start, -length), add_days(start, -1)


def funnel(leads):
    counts = [count_at_stage(leads, stage) for stage in range(6)]
    conversions = [100.0 if index == 0 else (counts[index] / counts[index - 1] * 100 if counts[index - 1] else None)
                   for index in range(6)]
    dwells = [average_dwell(leads, stage) for stage in range(6)]
    return counts, conversions, dwells


def fmt(value, suffix=""):
    """按 JS toFixed(1) 的进位规则格式化：81.25 应得 81.3，而 Python 默认是 81.2。"""
    if value is None:
        return "—"
    return ("%.1f" % (js_round(value * 10) / 10)) + suffix


def main():
    leads = generate_leads()
    start, end = "2026-10-01", REFERENCE_DATE
    prev_start, prev_end = previous_range(start, end)
    cohort = [lead for lead in leads if in_range(lead, start, end)]
    previous = [lead for lead in leads if in_range(lead, prev_start, prev_end)]

    counts, conversions, dwells = funnel(cohort)
    prev_counts, prev_conversions, prev_dwells = funnel(previous)

    lines = []
    lines.append("招商漏斗数字复现（纯 Python 标准库，无第三方依赖）")
    lines.append("数据：%d 条虚构线索，种子 %d，参考日 %s" % (len(leads), SEED, REFERENCE_DATE))
    lines.append("口径：主管（团队）/ 来源渠道 / 全部")
    lines.append("")
    lines.append("当前周期 %s 至 %s，线索 %d 条" % (start, end, counts[0]))
    lines.append("%-8s %6s %10s %12s %10s %8s" % ("层级", "数量", "层间转化", "平均停留", "上期数量", "差值"))
    for index, name in enumerate(STAGE_NAMES):
        lines.append("%-8s %6d %10s %12s %10d %8s" % (
            name,
            counts[index],
            fmt(conversions[index], "%"),
            fmt(dwells[index], " 天"),
            prev_counts[index],
            "%+d" % (counts[index] - prev_counts[index]),
        ))
    lines.append("")
    lines.append("上期 %s 至 %s，线索 %d 条，六层 %s" % (prev_start, prev_end, prev_counts[0],
                                                     "/".join(str(value) for value in prev_counts)))
    lines.append("上期平均停留 %s" % " / ".join(fmt(value, " 天") for value in prev_dwells))
    lines.append("")

    checks = []
    checks.append(("总线索数 244", len(leads) == 244))
    checks.append(("首层数量 48", counts[0] == 48))
    checks.append(("六层数量 %s" % "/".join(str(value) for value in EXPECTED_COUNTS), counts == EXPECTED_COUNTS))
    checks.append(("数量逐层不增", all(counts[index] <= counts[index - 1] for index in range(1, 6))))
    checks.append(("上期六层 %s" % "/".join(str(value) for value in EXPECTED_PREVIOUS_COUNTS),
                   prev_counts == EXPECTED_PREVIOUS_COUNTS))
    checks.append(("上期数量逐层不增", all(prev_counts[index] <= prev_counts[index - 1] for index in range(1, 6))))

    lines.append("自检（与 docs/checks/ac-checklist.md 记录逐项比对）")
    ok = True
    for label, passed in checks:
        lines.append("  [%s] %s" % ("OK" if passed else "FAIL", label))
        ok = ok and passed
    lines.append("")
    lines.append("结果：%s" % ("全部一致，六层数字可脱离前端复现" if ok else "存在不一致，前端口径已漂移"))

    text = "\n".join(lines) + "\n"
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(text, encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdout.write(text)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
