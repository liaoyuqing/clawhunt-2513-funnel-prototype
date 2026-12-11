import type { LossReasonRow } from "../lib/funnel";
import { lossTotal } from "../lib/funnel";
import { formatPercent } from "../lib/date";

interface LossReasonsProps {
  rows: LossReasonRow[];
  dimensionLabel: string;
}

export function LossReasons(props: LossReasonsProps) {
  const { rows, dimensionLabel } = props;
  const total = lossTotal(rows);
  const max = rows.reduce((value, row) => Math.max(value, row.count), 0);

  return (
    <section className="card loss-card" aria-label="流失原因分布">
      <header className="card-head">
        <div>
          <h2>流失原因分布</h2>
          <p className="muted">统计口径：{dimensionLabel} · 已标记流失的线索，共 {total} 条</p>
        </div>
      </header>
      {total === 0 ? (
        <p className="empty-inline" data-testid="loss-empty">所选范围暂无流失记录。</p>
      ) : (
        <div className="loss-chart" data-testid="loss-chart">
          {rows.map((row) => {
            const share = max > 0 ? (row.count / max) * 100 : 0;
            return (
              <div className="loss-row" key={row.reason} data-testid={`loss-row-${row.reason}`}>
                <span className="loss-label">{row.reason}</span>
                <span className="loss-track">
                  <span className="loss-fill" style={{ width: `${share}%` }} aria-hidden="true" />
                </span>
                <span className="loss-value">
                  <b data-testid={`loss-count-${row.reason}`}>{row.count}</b>
                  <span className="loss-share">{formatPercent(row.share, 0)}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
      <p className="unit-note">占比 = 该原因条数 ÷ 已流失线索总数；同一线索只计一个主要原因。</p>
    </section>
  );
}
