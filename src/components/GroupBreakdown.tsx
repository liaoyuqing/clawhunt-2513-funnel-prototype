import type { GroupSummary } from "../lib/funnel";
import { formatPercent } from "../lib/date";

interface GroupBreakdownProps {
  dimensionLabel: string;
  groups: GroupSummary[];
  activeGroup: string;
  onPick: (group: string) => void;
  stageNames: string[];
}

export function GroupBreakdown(props: GroupBreakdownProps) {
  const { dimensionLabel, groups, activeGroup, onPick, stageNames } = props;

  return (
    <section className="card group-card" aria-label="分组概览">
      <header className="card-head">
        <div>
          <h2>分组概览 · {dimensionLabel}</h2>
          <p className="muted">各分组在同一时间范围内的六层数量；点击任意行可切换到该分组。</p>
        </div>
      </header>
      <div className="table-wrap">
        <table className="group-table" data-testid="group-table">
          <thead>
            <tr>
              <th scope="col">{dimensionLabel}</th>
              {stageNames.map((name) => (
                <th scope="col" key={name}>{name}</th>
              ))}
              <th scope="col">总转化率</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr
                key={group.key}
                data-testid={`group-row-${group.key}`}
                className={activeGroup === group.key ? "is-active" : undefined}
                onClick={() => onPick(group.key)}
              >
                <th scope="row">{group.key}</th>
                {group.counts.map((count, index) => (
                  <td key={`${group.key}-${stageNames[index]}`}>{count}</td>
                ))}
                <td className="strong">{formatPercent(group.overallConversion)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
