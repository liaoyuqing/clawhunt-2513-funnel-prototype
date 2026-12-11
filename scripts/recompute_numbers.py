#!/usr/bin/env python3
"""纯标准库复刻前端的数据生成与漏斗聚合，用于在正文之外独立核对六层数字。

与 src/data/leads.ts、src/lib/funnel.ts 同源同口径：同样的 mulberry32 种子推进、
同样的阶段推进概率与最短天数、同样的停留天数定义、同样的自然周期对齐。
本月对比上一自然月、本季度对比上一自然季度、自定义对比等长前移窗口。
六层数量不是先生成再断言：区间过滤 created → 按 status 过滤 → count(distinct lead.id)，
单调是状态集合逐层包含的必然结果，脚本末尾另做一次独立去重复算。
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

DATA_MAX_DATE = "2026-12-10"  # 数据截止日，与 src/lib/date.ts 的 DATA_MAX_DATE 一致
REFERENCE_DATE = DATA_MAX_DATE
SEED = 20261123

MONTH_COUNTS = [18, 20, 22, 19, 24, 26, 22, 20, 25, 24, 16, 8]
STAGE_MIN_AGE = [0, 2, 4, 9, 14, 22]
STAGE_PROB = [1, 0.72, 0.86, 0.58, 0.62, 0.5]
STAGE_GAP = [0, 3, 4, 8, 7, 12]

STAGE_NAMES = ["线索", "有效线索", "已联系", "已带看", "报价中", "已签约"]
# 线索业务状态：与 src/lib/stages.ts 的 STAGE_STATUS 同序，漏斗数量按它过滤。
STATUS_ORDER = ["new", "valid", "contacted", "viewed", "quoted", "signed"]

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
EXPECTED_PREVIOUS_COUNTS = [67, 54, 44, 23, 14, 5]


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
                "id": "LD-%04d" % (len(leads) + 1),
                "created": created,
                "stage": stage,
                "status": STATUS_ORDER[stage],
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
    """单层数量 = 按 status 过滤后 count(distinct lead)，与 funnel.ts 的派生链一致。"""
    return len({lead["id"] for lead in leads if STATUS_ORDER.index(lead["status"]) >= stage})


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


def month_start(iso):
    return iso[:8] + "01"


def month_end(iso):
    year, month = int(iso[:4]), int(iso[5:7])
    return "%04d-%02d-%02d" % (year, month, last_day_of_month(year, month))


def quarter_start(iso):
    year, month = int(iso[:4]), int(iso[5:7])
    first = (month - 1) // 3 * 3 + 1
    return "%04d-%02d-01" % (year, first)


def quarter_end(iso):
    start = quarter_start(iso)
    year, month = int(start[:4]), int(start[5:7]) + 2
    return "%04d-%02d-%02d" % (year, month, last_day_of_month(year, month))


def previous_period(start, end, preset):
    """三分支：本月对上一自然月、本季度对上一自然季度、自定义等长前移。"""
    if preset == "month":
        prev_end = add_days(month_start(end), -1)
        return month_start(prev_end), prev_end, "natural_month", end < month_end(end)
    if preset == "quarter":
        prev_end = add_days(quarter_start(end), -1)
        return quarter_start(prev_end), prev_end, "natural_quarter", end < quarter_end(end)
    length = days_between(start, end) + 1
    return add_days(start, -length), add_days(end, -length), "custom_shift", False


def funnel(leads):
    """六层数量只从线索状态派生；不接收任何外部传入的各层数字。"""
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


def fmt_signed(value, suffix):
    """带正负号的一位小数，用于两期差值；0 也明确写 +0.0。"""
    if value is None:
        return "—"
    return ("%+.1f" % (js_round(value * 10) / 10)) + suffix


def main():
    leads = generate_leads()
    start, end = "2026-10-01", REFERENCE_DATE
    prev_start, prev_end, mode, partial = previous_period(start, end, "quarter")
    cohort = [lead for lead in leads if in_range(lead, start, end)]
    previous = [lead for lead in leads if in_range(lead, prev_start, prev_end)]

    counts, conversions, dwells = funnel(cohort)
    prev_counts, prev_conversions, prev_dwells = funnel(previous)

    branches = []
    for preset, cur_start, cur_end in (
        ("month", "2026-12-01", REFERENCE_DATE),
        ("quarter", start, end),
        ("custom", "2026-11-01", "2026-11-30"),
    ):
        b_start, b_end, b_mode, b_partial = previous_period(cur_start, cur_end, preset)
        branches.append((preset, cur_start, cur_end, b_start, b_end, b_mode, b_partial))

    lines = []
    lines.append("招商漏斗数字复现（纯 Python 标准库，无第三方依赖）")
    lines.append("数据：%d 条虚构线索，种子 %d，数据截止日 %s" % (len(leads), SEED, DATA_MAX_DATE))
    lines.append("派生：created 落在区间 → status 达到该层 → count(distinct lead.id)")
    lines.append("口径：主管（团队）/ 来源渠道 / 全部")
    lines.append("对比规则：本月→上一自然月，本季度→上一自然季度全量，自定义→等长前移窗口")
    lines.append("")
    lines.append("三分支区间（离线断言）")
    for preset, cur_start, cur_end, b_start, b_end, b_mode, b_partial in branches:
        lines.append("range=%s current=%s..%s previous=%s..%s mode=%s partial=%s" % (
            preset, cur_start, cur_end, b_start, b_end, b_mode, str(b_partial).lower()))
    lines.append("")
    lines.append("当前周期 %s 至 %s，线索 %d 条；对比区间 %s 至 %s（上一自然季度全量，mode=%s），线索 %d 条" % (
        start, end, counts[0], prev_start, prev_end, mode, prev_counts[0]))
    lines.append("三项指标 × 两期（本期 / 对比期 / 差值）")
    for index, name in enumerate(STAGE_NAMES):
        lines.append("%-8s 数量 %d / %d / %+d | 转化 %s / %s / %s | 停留 %s / %s / %s" % (
            name,
            counts[index],
            prev_counts[index],
            counts[index] - prev_counts[index],
            fmt(conversions[index], "%"),
            fmt(prev_conversions[index], "%"),
            fmt_signed(conversions[index] - prev_conversions[index], "pp"),
            fmt(dwells[index], " 天"),
            fmt(prev_dwells[index], " 天"),
            fmt_signed(dwells[index] - prev_dwells[index], " 天"),
        ))
    lines.append("")

    status_counts = [
        len({lead["id"] for lead in cohort if STATUS_ORDER.index(lead["status"]) >= stage})
        for stage in range(6)
    ]
    checks = []
    checks.append(("总线索数 244", len(leads) == 244))
    checks.append(("区间内线索 48 条", len(cohort) == 48))
    checks.append(("状态值均在 new/valid/contacted/viewed/quoted/signed",
                   all(lead["status"] in STATUS_ORDER for lead in leads)))
    checks.append(("六层数量 = status 过滤后 count(distinct lead)",
                   status_counts == counts == EXPECTED_COUNTS))
    checks.append(("首层数量 48", counts[0] == 48))
    checks.append(("六层数量 %s" % "/".join(str(value) for value in EXPECTED_COUNTS), counts == EXPECTED_COUNTS))
    checks.append(("数量逐层不增", all(counts[index] <= counts[index - 1] for index in range(1, 6))))
    checks.append(("本月分支 current=12-01..12-10 previous=2026-11-01..2026-11-30 mode=natural_month",
                   branches[0][3:6] == ("2026-11-01", "2026-11-30", "natural_month")))
    checks.append(("本季度分支 current=10-01..12-10 previous=2026-07-01..2026-09-30 mode=natural_quarter",
                   (prev_start, prev_end, mode) == ("2026-07-01", "2026-09-30", "natural_quarter")))
    checks.append(("自定义分支 current=2026-11-01..2026-11-30 previous=2026-10-02..2026-10-31 mode=custom_shift",
                   branches[2][3:6] == ("2026-10-02", "2026-10-31", "custom_shift")))
    checks.append(("对比期六层 %s" % "/".join(str(value) for value in EXPECTED_PREVIOUS_COUNTS),
                   prev_counts == EXPECTED_PREVIOUS_COUNTS))
    checks.append(("对比期数量逐层不增", all(prev_counts[index] <= prev_counts[index - 1] for index in range(1, 6))))
    checks.append(("对比期转化率 100.0/80.6/81.5/52.3/60.9/35.7",
                   [fmt(value, "%") for value in prev_conversions] ==
                   ["100.0%", "80.6%", "81.5%", "52.3%", "60.9%", "35.7%"]))
    checks.append(("对比期平均停留 47.2/33.6/26.8/21.8/19.7/14.2 天",
                   [fmt(value, " 天") for value in prev_dwells] ==
                   ["47.2 天", "33.6 天", "26.8 天", "21.8 天", "19.7 天", "14.2 天"]))
    checks.append(("三项指标两期齐全", all(value is not None for value in
                   prev_counts + prev_conversions + prev_dwells)))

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
