import { useMemo, useState } from "react";
import { LEADS } from "./data/leads";
import {
  DATA_MAX_DATE,
  daysBetween,
  formatRange,
  monthRange,
  previousPeriod,
  previousPeriodNote,
  quarterRange,
  resolveReferenceDate,
} from "./lib/date";
import type { DemoState, DimensionKey, Lead, RangePreset, Role } from "./lib/types";
import {
  DIMENSION_LABELS,
  applyGroup,
  buildFunnel,
  cohortInRange,
  computeLossReasons,
  leadsAtStage,
  summarizeGroups,
} from "./lib/funnel";
import { SELF_OWNER, roleLabel, scopeByRole } from "./lib/roles";
import { STAGES, STAGE_TOTAL } from "./lib/stages";
import { FilterBar } from "./components/FilterBar";
import { FunnelBoard } from "./components/FunnelBoard";
import { GroupBreakdown } from "./components/GroupBreakdown";
import { LossReasons } from "./components/LossReasons";
import { DrillDrawer } from "./components/DrillDrawer";
import { LeadDetailView } from "./components/LeadDetailView";
import { EmptyState, ErrorState, LoadingState } from "./components/StateFrames";

function resolveRange(preset: RangePreset, start: string, end: string, reference: string) {
  if (preset === "month") return monthRange(reference);
  if (preset === "quarter") return quarterRange(reference);
  return { start, end };
}

export default function App() {
  // 参考日 = min(今天, 数据截止日 2026-12-10)，在挂载时解析一次；之后运行也不会把 2026-12 当成本月至今。
  const reference = useMemo(() => resolveReferenceDate(), []);
  const [role, setRole] = useState<Role>("supervisor");
  const [dimension, setDimension] = useState<DimensionKey>("channel");
  const [group, setGroup] = useState<string>("all");
  const [preset, setPreset] = useState<RangePreset>("quarter");
  const [customStart, setCustomStart] = useState("2026-11-01");
  const [customEnd, setCustomEnd] = useState("2026-11-30");
  const [compare, setCompare] = useState(false);
  const [demo, setDemo] = useState<DemoState>("live");
  const [drawerStage, setDrawerStage] = useState<number | null>(null);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);

  const range = useMemo(
    () => resolveRange(preset, customStart, customEnd, reference),
    [preset, customStart, customEnd, reference],
  );
  const rangeValid = daysBetween(range.start, range.end) >= 0;
  const rangeText = rangeValid ? formatRange(range) : "起始日期晚于结束日期";

  const comparison = useMemo(() => previousPeriod(range, preset), [range, preset]);
  const compareNote = useMemo(
    () => previousPeriodNote(range, comparison),
    [range, comparison],
  );
  const compareLabels = useMemo(() => {
    const previous = comparison.previous;
    const short = `${previous.start.slice(5)}~${previous.end.slice(5)}`;
    if (preset === "month") {
      return { current: "本期(本月至今)", previous: `对比期(上一自然月 ${short})` };
    }
    if (preset === "quarter") {
      return { current: "本期(季度至今)", previous: `对比期(上一自然季度 ${short})` };
    }
    return { current: "本期(自定义区间)", previous: `对比期(等长前移窗口 ${short})` };
  }, [preset, comparison]);

  const roleLeads = useMemo(() => scopeByRole(LEADS, role), [role]);
  const cohortAll = useMemo(() => cohortInRange(roleLeads, range), [roleLeads, range]);
  const previousCohortAll = useMemo(
    () => cohortInRange(roleLeads, comparison.previous),
    [roleLeads, comparison],
  );

  const allow = useMemo(
    () => (role === "salesperson" && dimension === "owner" ? new Set([SELF_OWNER]) : undefined),
    [role, dimension],
  );
  const groups = useMemo(
    () => summarizeGroups(cohortAll, dimension, reference, { allow }),
    [cohortAll, dimension, allow, reference],
  );

  const activeGroup =
    group === "all" || groups.some((item) => item.key === group) ? group : "all";
  const cohort = useMemo(
    () => applyGroup(cohortAll, dimension, activeGroup),
    [cohortAll, dimension, activeGroup],
  );
  const previousCohort = useMemo(
    () => applyGroup(previousCohortAll, dimension, activeGroup),
    [previousCohortAll, dimension, activeGroup],
  );
  const lossRows = useMemo(() => computeLossReasons(cohort), [cohort]);

  const funnel = useMemo(() => {
    try {
      return {
        data: buildFunnel(cohort, {
          reference,
          compare,
          previousCohort: compare ? previousCohort : null,
          label: `${dimension}:${activeGroup}`,
        }),
        error: null as string | null,
      };
    } catch (error) {
      return { data: null, error: error instanceof Error ? error.message : String(error) };
    }
  }, [cohort, previousCohort, compare, dimension, activeGroup, reference]);

  const drawerLeads = useMemo(
    () => (drawerStage === null ? [] : leadsAtStage(cohort, drawerStage)),
    [cohort, drawerStage],
  );

  const groupLabel = activeGroup === "all" ? "全部" : activeGroup;
  const roleNote =
    role === "salesperson"
      ? `业务员仅可查看本人（${SELF_OWNER}）的线索，业务员维度已锁定为本人`
      : "主管可查看团队全部业务员的线索";

  function changeDimension(next: DimensionKey) {
    setDimension(next);
    setGroup("all");
  }

  function changeRole(next: Role) {
    setRole(next);
    setGroup("all");
    setPreset("quarter");
  }

  function renderContent() {
    if (demo === "loading") return <LoadingState />;
    if (demo === "error") {
      return (
        <ErrorState
          message="原型模拟：漏斗聚合接口返回 500（sales/funnel 汇总失败），当前筛选条件下的数据未能加载。"
          onRetry={() => setDemo("live")}
        />
      );
    }
    if (funnel.error) {
      return (
        <ErrorState
          message={`数据校验未通过：${funnel.error}`}
          onRetry={() => setDemo("live")}
        />
      );
    }
    if (!funnel.data || funnel.data.empty) {
      return (
        <EmptyState
          onReset={() => {
            setPreset("quarter");
            setGroup("all");
            setDemo("live");
          }}
        />
      );
    }
    return (
      <>
        <div className="board-grid">
          <FunnelBoard
            data={funnel.data}
            dimensionLabel={DIMENSION_LABELS[dimension]}
            groupLabel={groupLabel}
            range={range}
            compareNote={compareNote}
            compareLabels={compareLabels}
            onOpenStage={(stage) => setDrawerStage(stage)}
          />
          <LossReasons rows={lossRows} dimensionLabel={DIMENSION_LABELS[dimension]} />
        </div>
        <GroupBreakdown
          dimensionLabel={DIMENSION_LABELS[dimension]}
          groups={groups}
          activeGroup={activeGroup}
          onPick={(key) => setGroup(key)}
          stageNames={STAGES.map((stage) => stage.name)}
        />
        <details className="card calc-card">
          <summary>六层计算口径与停留天数定义</summary>
          <dl className="calc-list">
            {STAGES.map((stage) => (
              <div key={stage.key}>
                <dt>{stage.name}</dt>
                <dd>
                  {stage.definition} {stage.dwell}
                </dd>
              </div>
            ))}
          </dl>
          <p className="unit-note">
            六层数量 = 区间内业务状态已达到该层的线索去重计数（count(distinct lead)）；
            第 k+1 层集合是第 k 层集合的子集，逐层不增是状态过滤的必然结果，assertMonotonic 只作兜底断言；
            转化率 = 本层数量 ÷ 上一层数量，首层以 100% 作为基准。
          </p>
        </details>
      </>
    );
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand-mark" aria-hidden="true">会</span>
          <span className="brand-name">会员空间平台 · 招商业务员工作台</span>
          <span className="topbar-note">可点击原型 · 数据全部为虚构值</span>
        </div>
      </header>

      <main className="layout">
        {detailLead ? (
          <LeadDetailView lead={detailLead} reference={reference} onBack={() => setDetailLead(null)} />
        ) : (
          <>
            <div className="page-head">
              <div>
                <p className="crumb">业务员工作台 / 招商漏斗</p>
                <h1>招商漏斗</h1>
                <p className="muted">
                  六层阶段转化、层级下钻与周期对比；
                  <span data-testid="data-cutoff">数据截至 {DATA_MAX_DATE}（演示数据）</span>
                  ，参考日 {reference}，共 {LEADS.length} 条虚构线索。
                </p>
              </div>
              <div className="role-switch">
                <span className="filter-label">当前身份</span>
                <div className="segmented" role="tablist" aria-label="当前身份">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={role === "supervisor"}
                    className={`seg-item${role === "supervisor" ? " is-active" : ""}`}
                    data-testid="role-tab-supervisor"
                    onClick={() => changeRole("supervisor")}
                  >
                    {roleLabel("supervisor")}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={role === "salesperson"}
                    className={`seg-item${role === "salesperson" ? " is-active" : ""}`}
                    data-testid="role-tab-salesperson"
                    onClick={() => changeRole("salesperson")}
                  >
                    {roleLabel("salesperson")}
                  </button>
                </div>
                {role === "salesperson" ? (
                  <span className="role-badge" data-testid="role-badge">仅本人数据</span>
                ) : null}
              </div>
            </div>

            <FilterBar
              dimension={dimension}
              onDimension={changeDimension}
              group={activeGroup}
              onGroup={setGroup}
              groups={groups.map((item) => ({ key: item.key, total: item.total }))}
              preset={preset}
              onPreset={setPreset}
              customStart={customStart}
              customEnd={customEnd}
              onCustomStart={setCustomStart}
              onCustomEnd={setCustomEnd}
              compare={compare}
              onCompare={setCompare}
              range={range}
              rangeText={rangeText}
              demo={demo}
              onDemo={setDemo}
              roleNote={roleNote}
            />

            {renderContent()}

            <footer className="page-foot">
              <span>
                招商漏斗原型 · {STAGE_TOTAL} 层 · 数据截至 {DATA_MAX_DATE}（演示数据） · 数据来自 src/data/leads.ts
              </span>
              <span className="muted">全部数量为虚构值；每层按线索状态过滤去重计数，逐层不增是过滤的必然结果。</span>
            </footer>
          </>
        )}
      </main>

      <DrillDrawer
        visible={drawerStage !== null}
        stage={drawerStage}
        leads={drawerLeads}
        dimensionLabel={DIMENSION_LABELS[dimension]}
        groupLabel={groupLabel}
        rangeText={rangeText}
        reference={reference}
        onClose={() => setDrawerStage(null)}
        onOpenLead={(lead) => {
          setDrawerStage(null);
          setDetailLead(lead);
        }}
      />
    </div>
  );
}
