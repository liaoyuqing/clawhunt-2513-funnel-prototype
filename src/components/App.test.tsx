import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { LEADS } from "../data/leads";
import { inRange, monthRange, previousPeriod, quarterRange } from "../lib/date";
import { buildFunnel } from "../lib/funnel";
import { STAGE_STATUS } from "../lib/stages";

const REF = "2026-12-10";

function countOf(leads: typeof LEADS, stage: number): number {
  return leads.filter((lead) => STAGE_STATUS.indexOf(lead.status) >= stage).length;
}

function readLayerCounts(): number[] {
  return [0, 1, 2, 3, 4, 5].map((index) =>
    Number(screen.getByTestId(`layer-${index}-count`).textContent),
  );
}

describe("漏斗主画板", () => {
  it("渲染六层，数量逐层不增，并显示转化率与平均停留天数", () => {
    render(<App />);
    const counts = readLayerCounts();
    expect(counts).toHaveLength(6);
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    expect(counts).toEqual([0, 1, 2, 3, 4, 5].map((stage) => countOf(cohort, stage)));
    for (let index = 1; index < counts.length; index += 1) {
      expect(counts[index]).toBeLessThanOrEqual(counts[index - 1]);
    }
    for (const index of [0, 1, 2, 3, 4, 5]) {
      expect(screen.getByTestId(`layer-${index}-conversion`).textContent).toMatch(/%$/);
      expect(screen.getByTestId(`layer-${index}-dwell`).textContent).toMatch(/天$/);
    }
    expect(screen.getByTestId("funnel-summary").textContent).toContain(`线索 ${cohort.length} 条`);
  });

  it("悬浮层名显示该层计算口径", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByTestId("layer-0-calc")).toBeNull();
    await user.hover(screen.getByTestId("layer-0-open"));
    const tip = await screen.findByTestId("layer-0-calc");
    expect(tip.textContent).toContain("线索 计算口径");
    expect(tip.textContent).toContain("所选期间内新建且仍在跟进的线索总数");
  });
});

describe("对比上一周期", () => {
  it("开启后每层显示数量、转化率、停留三组两期数值与差值", async () => {
    const user = userEvent.setup();
    render(<App />);
    const quarter = quarterRange(REF);
    const current = LEADS.filter((lead) => inRange(lead.createdAt, quarter));
    const previous = LEADS.filter(
      (lead) => inRange(lead.createdAt, previousPeriod(quarter, "quarter").previous),
    );
    const expected = buildFunnel(current, {
      reference: REF,
      compare: true,
      previousCohort: previous,
    });
    expect(screen.queryByTestId("layer-0-compare")).toBeNull();

    await user.click(screen.getByTestId("compare-switch"));

    for (const index of [0, 1, 2, 3, 4, 5]) {
      expect(screen.getByTestId(`layer-${index}-compare`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("compare-current-label").textContent).toBe("本期(季度至今)");
    expect(screen.getByTestId("compare-previous-label").textContent).toBe(
      "对比期(上一自然季度 07-01~09-30)",
    );
    const first = expected.stages[0];
    expect(screen.getByTestId("layer-0-count-current").textContent).toBe(String(first.count));
    expect(screen.getByTestId("layer-0-count-prev").textContent).toBe(String(first.previousCount));
    const delta = current.length - previous.length;
    const percent = ((delta / previous.length) * 100).toFixed(1);
    expect(screen.getByTestId("layer-0-delta").textContent).toContain(
      `${delta > 0 ? "+" : ""}${delta}（${percent}%`,
    );
    expect(screen.getByTestId("layer-0-delta")).toHaveClass("delta-down");

    const second = expected.stages[1];
    expect(screen.getByTestId("layer-1-conv-current").textContent).toBe(
      `${second.conversion?.toFixed(1)}%`,
    );
    expect(screen.getByTestId("layer-1-conv-prev").textContent).toBe(
      `${second.previousConversion?.toFixed(1)}%`,
    );
    expect(screen.getByTestId("layer-1-conv-delta").textContent).toMatch(/-?\d+(\.\d+)? pp/);
    expect(screen.getByTestId("layer-1-dwell-current").textContent).toBe(
      `${second.dwellDays?.toFixed(1)} 天`,
    );
    expect(screen.getByTestId("layer-1-dwell-prev").textContent).toBe(
      `${second.previousDwell?.toFixed(1)} 天`,
    );
    expect(screen.getByTestId("layer-1-dwell-delta").textContent).toMatch(/-?\d+(\.\d+)? 天/);
    expect(screen.getByTestId("compare-note").textContent).toBe(
      "当前区间为季度至今（2026-10-01 至 2026-12-10），对比区间为上一自然季度全量（2026-07-01 至 2026-09-30），差值含时间进度差异",
    );
    await user.hover(screen.getByTestId("layer-0-open"));
    const tip = await screen.findByTestId("layer-0-calc");
    expect(tip.textContent).toContain("对比区间为上一自然季度全量（2026-07-01 至 2026-09-30）");
    expect(tip.textContent).toContain("差值含时间进度差异");
  });
});

describe("下钻抽屉", () => {
  it("点击层打开抽屉，行数等于该层数量并含负责人、进入日期与停留天数", async () => {
    const user = userEvent.setup();
    render(<App />);
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    await user.click(screen.getByTestId("layer-2-open"));
    const drawer = await screen.findByTestId("drill-drawer");
    expect(screen.getByTestId("drill-title").textContent).toContain("已联系");
    const rows = within(drawer).getAllByTestId("drill-row");
    expect(rows).toHaveLength(countOf(cohort, 2));
    const firstRow = rows[0].textContent ?? "";
    expect(firstRow).toMatch(/LD-\d{4}/);
    expect(firstRow).toContain("2026-");
    expect(firstRow).toMatch(/\d+ 天/);
  });

  it("抽屉行可进入线索详情页并返回漏斗", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("layer-3-open"));
    const drawer = await screen.findByTestId("drill-drawer");
    const links = within(drawer).getAllByTestId(/^drill-detail-/);
    expect(links.length).toBeGreaterThan(0);
    await user.click(links[0]);
    expect(await screen.findByTestId("lead-detail")).toBeInTheDocument();
    expect(screen.getByTestId("detail-name").textContent).not.toBe("");
    expect(screen.getByTestId("detail-dwell").textContent).toMatch(/天$/);
    await user.click(screen.getByTestId("detail-back"));
    expect(await screen.findByTestId("funnel-board")).toBeInTheDocument();
  });

  it("切换到分组后下钻只包含该组线索", async () => {
    const user = userEvent.setup();
    render(<App />);
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, quarterRange(REF)));
    const group = cohort.filter((lead) => lead.channel === "行业展会");
    await user.click(screen.getByTestId("group-chip-行业展会"));
    expect(screen.getByTestId("funnel-context").textContent).toContain("行业展会");
    await user.click(screen.getByTestId("layer-2-open"));
    const drawer = await screen.findByTestId("drill-drawer");
    const rows = within(drawer).getAllByTestId("drill-row");
    expect(rows).toHaveLength(countOf(group, 2));
    expect(rows.length).toBeLessThan(countOf(cohort, 2));
  });
});

describe("样本不足与空态", () => {
  it("本月仅 8 条线索时显示样本不足提示", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByTestId("sample-banner")).toBeNull();
    await user.click(screen.getByTestId("range-tab-month"));
    const month = monthRange(REF);
    const cohort = LEADS.filter((lead) => inRange(lead.createdAt, month));
    expect(cohort.length).toBeLessThan(10);
    expect(screen.getByTestId("sample-banner").textContent).toContain("样本不足 10 条，转化率仅供参考");
    expect(readLayerCounts()[0]).toBe(cohort.length);
  });

  it("自定义到没有线索的区间时显示整页空态并可回到本季度", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("range-tab-custom"));
    fireEvent.change(screen.getByTestId("custom-start"), { target: { value: "2027-01-01" } });
    fireEvent.change(screen.getByTestId("custom-end"), { target: { value: "2027-01-31" } });
    expect(await screen.findByTestId("state-empty")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "回到本季度" }));
    expect(await screen.findByTestId("funnel-board")).toBeInTheDocument();
  });
});

describe("加载与报错状态", () => {
  it("报错态显示错误信息，重试后回到漏斗", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("demo-tab-error"));
    expect(await screen.findByTestId("state-error")).toBeInTheDocument();
    expect(screen.getByTestId("error-message").textContent).toContain("500");
    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByTestId("funnel-board")).toBeInTheDocument();
  });

  it("加载态显示加载提示", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("demo-tab-loading"));
    expect(await screen.findByTestId("state-loading")).toBeInTheDocument();
    await user.click(screen.getByTestId("demo-tab-live"));
    expect(await screen.findByTestId("funnel-board")).toBeInTheDocument();
  });
});

describe("维度与角色", () => {
  it("维度切换到意向空间类型后分组与上下文同步变化", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("dimension-tab-spaceType"));
    expect(screen.getByTestId("funnel-context").textContent).toContain("意向空间类型");
    expect(screen.getByTestId("group-chip-独立办公室")).toBeInTheDocument();
    expect(screen.getByTestId("group-table").textContent).toContain("联合工位");
  });

  it("业务员角色只能看本人数据，业务员维度锁定为本人", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("role-tab-salesperson"));
    expect(screen.getByTestId("role-badge").textContent).toContain("仅本人数据");
    await user.click(screen.getByTestId("dimension-tab-owner"));
    expect(screen.getByTestId("group-chip-张岚")).toBeInTheDocument();
    expect(screen.queryByTestId("group-chip-陈骏")).toBeNull();
    const self = LEADS.filter(
      (lead) => lead.owner === "张岚" && inRange(lead.createdAt, quarterRange(REF)),
    );
    await waitFor(() => {
      expect(readLayerCounts()).toEqual([0, 1, 2, 3, 4, 5].map((stage) => countOf(self, stage)));
    });
  });
});

describe("数据截止日与系统时间", () => {
  it("系统时间到 2027-03-01 时仍显示数据截至 2026-12-10（演示数据）", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-03-01T09:00:00+08:00"));
    try {
      render(<App />);
      expect(screen.getByTestId("data-cutoff").textContent).toBe("数据截至 2026-12-10（演示数据）");
      expect(screen.getByTestId("range-text").textContent).toBe("2026-10-01 至 2026-12-10");
      expect(readLayerCounts()).toEqual([48, 39, 35, 20, 13, 7]);
      fireEvent.click(screen.getByTestId("range-tab-month"));
      expect(screen.getByTestId("range-text").textContent).toBe("2026-12-01 至 2026-12-10");
      expect(readLayerCounts()[0]).toBe(8);
    } finally {
      vi.useRealTimers();
    }
  });
});

