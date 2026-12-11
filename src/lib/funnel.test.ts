import { describe, expect, it } from "vitest";
import type { Lead } from "./types";
import {
  FunnelInvariantError,
  applyGroup,
  assertMonotonic,
  averageDwellDays,
  buildFunnel,
  computeLossReasons,
  countDistinctLeadsAtStage,
  leadsAtStage,
  leadDwellDays,
  lossTotal,
  summarizeGroups,
} from "./funnel";
import { inRange, monthRange, previousPeriod, previousPeriodNote, quarterRange } from "./date";
import { SAMPLE_THRESHOLD, STAGES, STAGE_STATUS } from "./stages";
import { scopeByRole } from "./roles";
import { LEADS } from "../data/leads";

const REF = "2026-12-10";
let leadSequence = 0;

function makeLead(stage: number, overrides: Partial<Lead> = {}): Lead {
  leadSequence += 1;
  const id = `LD-TEST-${String(leadSequence).padStart(3, "0")}`;
  const entered: string[] = [];
  for (let index = 0; index <= stage; index += 1) {
    entered.push(`2026-01-${String(1 + index * 4).padStart(2, "0")}`);
  }
  return {
    id,
    name: "测试线索",
    owner: "张岚",
    channel: "行业展会",
    spaceType: "独立办公室",
    createdAt: "2026-01-01",
    status: STAGE_STATUS[stage],
    stageEntered: entered,
    lostAt: null,
    lostReason: null,
    signedAt: stage >= 5 ? entered[5] : null,
    note: "",
    ...overrides,
  };
}

describe("漏斗数量与单调不增", () => {
  it("真实数据集在任一季度、月份、维度分组下数量逐层不增", () => {
    const ranges = [
      monthRange(REF),
      quarterRange(REF),
      { start: "2026-01-01", end: "2026-12-10" },
    ];
    for (const range of ranges) {
      const cohort = LEADS.filter((lead) => inRange(lead.createdAt, range));
      for (const dimension of ["channel", "spaceType", "owner"] as const) {
        const groups = summarizeGroups(cohort, dimension, REF);
        for (const group of groups) {
          const funnel = buildFunnel(applyGroup(cohort, dimension, group.key), {
            reference: REF,
            compare: false,
          });
          const counts = funnel.stages.map((stage) => stage.count);
          for (let index = 1; index < counts.length; index += 1) {
            expect(counts[index]).toBeLessThanOrEqual(counts[index - 1]);
          }
          assertMonotonic(counts, `${dimension}:${group.key}`);
        }
      }
    }
  });

  it("每层数量等于已到达该层的线索条数", () => {
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    const funnel = buildFunnel(cohort, { reference: REF, compare: false });
    STAGES.forEach((_, index) => {
      expect(funnel.stages[index].count).toBe(
        cohort.filter((lead) => STAGE_STATUS.indexOf(lead.status) >= index).length,
      );
    });
    expect(funnel.cohortSize).toBe(cohort.length);
  });

  it("断言函数对乱序、负数与层数不符的输入抛错", () => {
    expect(() => assertMonotonic([10, 12, 5, 2, 1, 0])).toThrow(FunnelInvariantError);
    expect(() => assertMonotonic([10, 8, -1, 0, 0, 0])).toThrow(/出现负数/);
    expect(() => assertMonotonic([10, 8, 5])).toThrow(/期望 6 层/);
    expect(() => assertMonotonic([10, 8, 6, 4, 2, 1])).not.toThrow();
    try {
      assertMonotonic([10, 12, 5, 2, 1, 0], "演示分组");
    } catch (error) {
      const failure = error as FunnelInvariantError;
      expect(failure.code).toBe("FUNNEL_NOT_MONOTONIC");
      expect(failure.message).toContain("演示分组");
      expect(failure.counts).toEqual([10, 12, 5, 2, 1, 0]);
    }
  });
});

describe("六层数量由线索状态派生（独立复算）", () => {
  // 本组用例不调用 funnel.ts 的统计函数：状态序、区间过滤、去重计数全部在用例内用原始数组完成，
  // 用来证明 buildFunnel 的数字确实来自 244 条线索的 status，而不是先生成六层数字再断言单调。
  const STATUS_ORDER = ["new", "valid", "contacted", "viewed", "quoted", "signed"];

  function independentCounts(start: string, end: string): number[] {
    const inWindow = LEADS.filter((lead) => lead.createdAt >= start && lead.createdAt <= end);
    return STATUS_ORDER.map((_, stage) => {
      const ids = new Set(
        inWindow
          .filter((lead) => STATUS_ORDER.indexOf(lead.status) >= stage)
          .map((lead) => lead.id),
      );
      return ids.size;
    });
  }

  it("原始数组按区间与状态过滤去重后，与 buildFunnel 逐层相等", () => {
    const start = "2026-10-01";
    const end = "2026-12-10";
    const independent = independentCounts(start, end);
    const inWindow = LEADS.filter((lead) => lead.createdAt >= start && lead.createdAt <= end);
    expect(inWindow).toHaveLength(48);
    expect(independent).toEqual([48, 39, 35, 20, 13, 7]);
    const funnel = buildFunnel(inWindow, { reference: REF, compare: false });
    expect(funnel.stages.map((stage) => stage.count)).toEqual(independent);
  });

  it("单调来自集合包含：第 k+1 层的线索 id 集合是第 k 层的子集", () => {
    const inWindow = LEADS.filter(
      (lead) => lead.createdAt >= "2026-10-01" && lead.createdAt <= "2026-12-10",
    );
    const idSets = STATUS_ORDER.map(
      (_, stage) =>
        new Set(
          inWindow
            .filter((lead) => STATUS_ORDER.indexOf(lead.status) >= stage)
            .map((lead) => lead.id),
        ),
    );
    for (let stage = 1; stage < idSets.length; stage += 1) {
      for (const id of idSets[stage]) expect(idSets[stage - 1].has(id)).toBe(true);
      expect(idSets[stage].size).toBeLessThanOrEqual(idSets[stage - 1].size);
    }
  });

  it("同一派生规则在本月区间同样成立（8 条）", () => {
    const independent = independentCounts("2026-12-01", "2026-12-10");
    expect(independent[0]).toBe(8);
    const inWindow = LEADS.filter(
      (lead) => lead.createdAt >= "2026-12-01" && lead.createdAt <= "2026-12-10",
    );
    const funnel = buildFunnel(inWindow, { reference: REF, compare: false });
    expect(funnel.stages.map((stage) => stage.count)).toEqual(independent);
  });
});

describe("自然周期对比口径", () => {
  it("本月对上一自然月，本季度对上一自然季度，自定义等长前移", () => {
    const month = previousPeriod(monthRange(REF), "month");
    expect(month.mode).toBe("natural_month");
    expect(month.previous).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(month.periodEnd).toBe("2026-12-31");
    expect(month.partial).toBe(true);

    const quarter = previousPeriod(quarterRange(REF), "quarter");
    expect(quarter.mode).toBe("natural_quarter");
    expect(quarter.previous).toEqual({ start: "2026-07-01", end: "2026-09-30" });
    expect(quarter.periodEnd).toBe("2026-12-31");
    expect(quarter.partial).toBe(true);

    const custom = previousPeriod({ start: "2026-11-01", end: "2026-11-30" }, "custom");
    expect(custom.mode).toBe("custom_shift");
    expect(custom.previous).toEqual({ start: "2026-10-02", end: "2026-10-31" });
    expect(custom.partial).toBe(false);
  });

  it("对比说明写明季度至今、上一自然季度全量与时间进度差异", () => {
    const range = quarterRange(REF);
    const note = previousPeriodNote(range, previousPeriod(range, "quarter"));
    expect(note).toContain("当前区间为季度至今（2026-10-01 至 2026-12-10）");
    expect(note).toContain("对比区间为上一自然季度全量（2026-07-01 至 2026-09-30）");
    expect(note).toContain("差值含时间进度差异");
  });
});

describe("周期对比差值", () => {
  it("按上期基数计算绝对差、百分比与转化率百分点差", () => {
    const current = [makeLead(5), makeLead(3), makeLead(1), makeLead(0)];
    const previous = [makeLead(5), makeLead(2), makeLead(0)];
    const funnel = buildFunnel(current, {
      reference: REF,
      compare: true,
      previousCohort: previous,
    });

    expect(funnel.stages.map((stage) => stage.count)).toEqual([4, 3, 2, 2, 1, 1]);
    expect(funnel.stages.map((stage) => stage.previousCount)).toEqual([3, 2, 2, 1, 1, 1]);
    expect(funnel.stages[0].countDelta).toBe(1);
    expect(funnel.stages[0].countDeltaPct).toBeCloseTo(33.33, 1);
    expect(funnel.stages[3].countDelta).toBe(1);
    expect(funnel.stages[3].countDeltaPct).toBe(100);
    expect(funnel.stages[2].countDelta).toBe(0);
    expect(funnel.stages[1].conversionDeltaPp).toBeCloseTo(8.33, 1);
    expect(funnel.stages[2].conversionDeltaPp).toBeCloseTo(-33.33, 1);
    expect(funnel.previousCohortSize).toBe(3);
  });

  it("关闭对比时不返回上期数值", () => {
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    const funnel = buildFunnel(cohort, { reference: REF, compare: false });
    expect(funnel.stages.every((stage) => stage.previousCount === null)).toBe(true);
    expect(funnel.stages.every((stage) => stage.countDelta === null)).toBe(true);
    expect(funnel.previousCohortSize).toBeNull();
  });

  it("上期为零时百分比差为 null，绝对差仍可计算", () => {
    const funnel = buildFunnel([makeLead(1)], {
      reference: REF,
      compare: true,
      previousCohort: [],
    });
    expect(funnel.stages[0].previousCount).toBe(0);
    expect(funnel.stages[0].countDelta).toBe(1);
    expect(funnel.stages[0].countDeltaPct).toBeNull();
  });

  it("首层转化率为 100%，其后为本层除以上一层", () => {
    const funnel = buildFunnel([makeLead(5), makeLead(2), makeLead(0), makeLead(0)], {
      reference: REF,
      compare: false,
    });
    expect(funnel.stages.map((stage) => stage.count)).toEqual([4, 2, 2, 1, 1, 1]);
    expect(funnel.stages[0].conversion).toBe(100);
    expect(funnel.stages[1].conversion).toBe(50);
    expect(funnel.stages[2].conversion).toBe(100);
    expect(funnel.stages[3].conversion).toBe(50);
  });
});

describe("停留天数", () => {
  it("进入下一层的按两层日期差计算，仍在层内的截至参考日", () => {
    const advanced = makeLead(3, {
      stageEntered: ["2026-01-01", "2026-01-05", "2026-01-10", "2026-01-20"],
    });
    expect(leadDwellDays(advanced, 0, REF)).toBe(4);
    expect(leadDwellDays(advanced, 1, REF)).toBe(5);
    expect(leadDwellDays(advanced, 2, REF)).toBe(10);
    expect(leadDwellDays(advanced, 3, "2026-01-31")).toBe(11);
    expect(leadDwellDays(advanced, 4, REF)).toBeNull();
  });

  it("流失线索按流失日期截断停留天数", () => {
    const lost = makeLead(2, {
      stageEntered: ["2026-01-01", "2026-01-06", "2026-01-12"],
      lostAt: "2026-01-18",
      lostReason: "预算不符",
    });
    expect(leadDwellDays(lost, 2, REF)).toBe(6);
    expect(leadDwellDays(lost, 0, REF)).toBe(5);
  });

  it("平均停留天数按层内线索求均值并保留一位小数", () => {
    const first = makeLead(2, {
      stageEntered: ["2026-01-01", "2026-01-05", "2026-01-09"],
    });
    const second = makeLead(2, {
      stageEntered: ["2026-01-01", "2026-01-05", "2026-01-20"],
    });
    expect(averageDwellDays([first, second], 1, "2026-01-31")).toBe(9.5);
    expect(averageDwellDays([first, second], 2, "2026-01-31")).toBe(16.5);
  });
});

describe("样本阈值与空态分支", () => {
  it(`线索数低于 ${SAMPLE_THRESHOLD} 时标记样本不足`, () => {
    const nine = Array.from({ length: 9 }, () => makeLead(0));
    const ten = Array.from({ length: 10 }, () => makeLead(0));
    expect(buildFunnel(nine, { reference: REF, compare: false }).insufficientSample).toBe(true);
    expect(buildFunnel(ten, { reference: REF, compare: false }).insufficientSample).toBe(false);
  });

  it("空集返回空态标记且各层数量为零", () => {
    const funnel = buildFunnel([], { reference: REF, compare: false });
    expect(funnel.empty).toBe(true);
    expect(funnel.cohortSize).toBe(0);
    expect(funnel.stages.map((stage) => stage.count)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(funnel.stages[0].conversion).toBe(100);
    expect(funnel.stages[1].conversion).toBeNull();
  });
});

describe("下钻过滤", () => {
  it("只返回已到达该层的线索并按进入日期倒序", () => {
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    const rows = leadsAtStage(cohort, 3);
    expect(rows.length).toBe(countDistinctLeadsAtStage(cohort, 3));
    expect(rows.every((lead) => STAGE_STATUS.indexOf(lead.status) >= 3)).toBe(true);
    for (let index = 1; index < rows.length; index += 1) {
      expect(rows[index - 1].stageEntered[3] >= rows[index].stageEntered[3]).toBe(true);
    }
    expect(leadsAtStage(cohort, 5).every((lead) => lead.signedAt !== null)).toBe(true);
  });

  it("分组过滤后下钻只包含该组成员", () => {
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    const group = applyGroup(cohort, "channel", "行业展会");
    expect(group.every((lead) => lead.channel === "行业展会")).toBe(true);
    expect(leadsAtStage(group, 2).every((lead) => lead.channel === "行业展会")).toBe(true);
  });
});

describe("流失原因与分组汇总", () => {
  it("五种流失原因固定返回，占比合计为 100%", () => {
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    const rows = computeLossReasons(cohort);
    expect(rows.map((row) => row.reason).sort()).toEqual(
      ["无需求", "预算不符", "已选竞品", "联系不上", "其他"].sort(),
    );
    expect(lossTotal(rows)).toBe(cohort.filter((lead) => lead.lostReason !== null).length);
    const share = rows.reduce((sum, row) => sum + row.share, 0);
    expect(share).toBeCloseTo(100, 6);
  });

  it("分组汇总的每行同样满足逐层不增", () => {
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    for (const dimension of ["channel", "spaceType", "owner"] as const) {
      for (const group of summarizeGroups(cohort, dimension, REF)) {
        expect(group.counts.length).toBe(6);
        assertMonotonic(group.counts, group.key);
        expect(group.total).toBe(group.counts[0]);
        expect(group.signed).toBe(group.counts[5]);
      }
    }
  });
});

describe("角色可见范围", () => {
  it("业务员只能看到本人线索，主管看到团队", () => {
    const self = scopeByRole(LEADS, "salesperson");
    expect(self.length).toBeGreaterThan(0);
    expect(new Set(self.map((lead) => lead.owner))).toEqual(new Set(["张岚"]));
    expect(scopeByRole(LEADS, "supervisor").length).toBe(LEADS.length);
  });
});
