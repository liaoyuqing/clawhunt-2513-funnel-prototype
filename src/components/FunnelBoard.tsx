import { useState } from "react";
import type { FunnelData } from "../lib/funnel";
import type { DateRange } from "../lib/types";
import { formatDeltaCount, formatPercent, formatRange, formatSigned } from "../lib/date";
import { SAMPLE_HINT, UNIT_NOTE } from "../lib/stages";

interface FunnelBoardProps {
  data: FunnelData;
  dimensionLabel: string;
  groupLabel: string;
  range: DateRange;
  compareNote: string;
  compareLabels: { current: string; previous: string };
  onOpenStage: (stage: number) => void;
}

function deltaClass(value: number | null): string {
  if (value === null || value === 0) return "delta delta-flat";
  return value > 0 ? "delta delta-up" : "delta delta-down";
}

export function FunnelBoard(props: FunnelBoardProps) {
  const { data, dimensionLabel, groupLabel, range, compareNote, compareLabels, onOpenStage } = props;
  const [activeTip, setActiveTip] = useState<number | null>(null);
  const base = data.stages[0]?.count ?? 0;
  const signed = data.stages[data.stages.length - 1]?.count ?? 0;
  const overall = base > 0 ? (signed / base) * 100 : null;

  return (
    <section className="card funnel-card" aria-label="招商漏斗">
      <header className="card-head">
        <div>
          <h2>招商漏斗 · 6 层</h2>
          <p className="muted" data-testid="funnel-context">
            {dimensionLabel}：{groupLabel} · {formatRange(range)}
          </p>
        </div>
        <div className="funnel-summary" data-testid="funnel-summary">
          <span>
            线索 <b>{base}</b> 条
          </span>
          <span>
            签约 <b>{signed}</b> 条
          </span>
          <span>
            全链路转化 <b>{formatPercent(overall)}</b>
          </span>
        </div>
      </header>

      {data.insufficientSample ? (
        <div className="sample-inline" data-testid="sample-banner" role="status">
          <span className="sample-dot" aria-hidden="true" />
          {SAMPLE_HINT}
        </div>
      ) : null}

      {data.compare ? (
        <p className="compare-note" data-testid="compare-note">{compareNote}</p>
      ) : null}

      {data.compare ? (
        <div className="compare-head" data-testid="compare-head">
          <span>指标</span>
          <span data-testid="compare-current-label">{compareLabels.current}</span>
          <span data-testid="compare-previous-label">{compareLabels.previous}</span>
          <span>差值</span>
        </div>
      ) : null}

      <div className="funnel-body" data-testid="funnel-board">
        {data.stages.map((stage) => {
          const share = base > 0 ? (stage.count / base) * 100 : 0;
          const width = `${Math.max(6, Math.round(share))}%`;
          return (
            <div className="funnel-row" key={stage.key} data-testid={`layer-${stage.index}`}>
              <div className="layer-name-cell">
                <button
                  type="button"
                  className="layer-name"
                  data-testid={`layer-${stage.index}-open`}
                  aria-describedby={`layer-${stage.index}-calc`}
                  onClick={() => onOpenStage(stage.index)}
                  onMouseEnter={() => setActiveTip(stage.index)}
                  onMouseLeave={() => setActiveTip((current) => (current === stage.index ? null : current))}
                  onFocus={() => setActiveTip(stage.index)}
                  onBlur={() => setActiveTip((current) => (current === stage.index ? null : current))}
                >
                  <span className="layer-index">{String(stage.index + 1).padStart(2, "0")}</span>
                  <span className="layer-title">{stage.name}</span>
                  <span className="calc-mark" aria-hidden="true">口径</span>
                </button>
                <span className="layer-sub">占比 {formatPercent(share, 0)}</span>
                {activeTip === stage.index ? (
                  <div className="calc-tip" role="tooltip" id={`layer-${stage.index}-calc`} data-testid={`layer-${stage.index}-calc`}>
                    <strong>{stage.name} 计算口径</strong>
                    <p>{stage.definition}</p>
                    <p className="tip-dwell">{stage.dwellNote}</p>
                    {data.compare ? <p className="tip-period">{compareNote}</p> : null}
                  </div>
                ) : null}
              </div>

              <div className="layer-bar-cell" onClick={() => onOpenStage(stage.index)}>
                <div className="funnel-track">
                  <div className="funnel-bar" style={{ width }} aria-hidden="true" />
                </div>
                <span className="layer-hint">点击本层查看线索明细</span>
              </div>

              <div className="layer-metric-cell">
                <div className="metric">
                  <span className="metric-label">数量</span>
                  <span className="metric-value" data-testid={`layer-${stage.index}-count`}>{stage.count}</span>
                </div>
                <div className="metric">
                  <span className="metric-label">层间转化</span>
                  <span className="metric-value" data-testid={`layer-${stage.index}-conversion`}>
                    {formatPercent(stage.conversion)}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">平均停留</span>
                  <span className="metric-value" data-testid={`layer-${stage.index}-dwell`}>
                    {stage.dwellDays === null ? "—" : `${stage.dwellDays.toFixed(1)} 天`}
                  </span>
                </div>
              </div>

              {data.compare ? (
                <div className="compare-grid" data-testid={`layer-${stage.index}-compare`}>
                  <div className="compare-row">
                    <span className="compare-metric">数量</span>
                    <span className="compare-val" data-testid={`layer-${stage.index}-count-current`}>{stage.count}</span>
                    <span className="compare-val" data-testid={`layer-${stage.index}-count-prev`}>{stage.previousCount ?? "—"}</span>
                    <span className={`compare-delta ${deltaClass(stage.countDelta)}`} data-testid={`layer-${stage.index}-delta`}>
                      {stage.countDelta === null ? "—" : formatDeltaCount(stage.countDelta)}
                      （{stage.countDeltaPct === null ? "—" : `${formatSigned(stage.countDeltaPct)}%`}）
                    </span>
                  </div>
                  <div className="compare-row">
                    <span className="compare-metric">转化率</span>
                    <span className="compare-val" data-testid={`layer-${stage.index}-conv-current`}>{formatPercent(stage.conversion)}</span>
                    <span className="compare-val" data-testid={`layer-${stage.index}-conv-prev`}>{formatPercent(stage.previousConversion)}</span>
                    <span className={`compare-delta ${deltaClass(stage.conversionDeltaPp)}`} data-testid={`layer-${stage.index}-conv-delta`}>
                      {stage.conversionDeltaPp === null ? "—" : `${formatSigned(stage.conversionDeltaPp)} pp`}
                    </span>
                  </div>
                  <div className="compare-row">
                    <span className="compare-metric">平均停留</span>
                    <span className="compare-val" data-testid={`layer-${stage.index}-dwell-current`}>
                      {stage.dwellDays === null ? "—" : `${stage.dwellDays.toFixed(1)} 天`}
                    </span>
                    <span className="compare-val" data-testid={`layer-${stage.index}-dwell-prev`}>
                      {stage.previousDwell === null ? "—" : `${stage.previousDwell.toFixed(1)} 天`}
                    </span>
                    <span className={`compare-delta ${deltaClass(stage.dwellDeltaDays)}`} data-testid={`layer-${stage.index}-dwell-delta`}>
                      {stage.dwellDeltaDays === null ? "—" : `${formatSigned(stage.dwellDeltaDays)} 天`}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="unit-note" data-testid="unit-note">{UNIT_NOTE}</p>
    </section>
  );
}
