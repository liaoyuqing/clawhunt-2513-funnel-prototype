import type { DateRange, DemoState, DimensionKey, RangePreset } from "../lib/types";
import { DIMENSION_LABELS } from "../lib/funnel";

interface GroupOption {
  key: string;
  total: number;
}

interface FilterBarProps {
  dimension: DimensionKey;
  onDimension: (value: DimensionKey) => void;
  group: string;
  onGroup: (value: string) => void;
  groups: GroupOption[];
  preset: RangePreset;
  onPreset: (value: RangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStart: (value: string) => void;
  onCustomEnd: (value: string) => void;
  compare: boolean;
  onCompare: (value: boolean) => void;
  range: DateRange;
  rangeText: string;
  demo: DemoState;
  onDemo: (value: DemoState) => void;
  roleNote: string;
}

const RANGE_TABS: { key: RangePreset; label: string }[] = [
  { key: "month", label: "本月" },
  { key: "quarter", label: "本季度" },
  { key: "custom", label: "自定义" },
];

const DEMO_TABS: { key: DemoState; label: string }[] = [
  { key: "live", label: "正常" },
  { key: "loading", label: "加载中" },
  { key: "error", label: "报错" },
];

export function FilterBar(props: FilterBarProps) {
  const {
    dimension,
    onDimension,
    group,
    onGroup,
    groups,
    preset,
    onPreset,
    customStart,
    customEnd,
    onCustomStart,
    onCustomEnd,
    compare,
    onCompare,
    rangeText,
    demo,
    onDemo,
    roleNote,
  } = props;

  return (
    <section className="card filter-card" aria-label="筛选条件">
      <div className="filter-row">
        <span className="filter-label">统计维度</span>
        <div className="segmented" role="tablist" aria-label="统计维度">
          {(Object.keys(DIMENSION_LABELS) as DimensionKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={dimension === key}
              className={`seg-item${dimension === key ? " is-active" : ""}`}
              data-testid={`dimension-tab-${key}`}
              onClick={() => onDimension(key)}
            >
              {DIMENSION_LABELS[key]}
            </button>
          ))}
        </div>
        <div className="chips" data-testid="group-chips" aria-label="分组">
          <button
            type="button"
            className={`chip${group === "all" ? " is-active" : ""}`}
            aria-pressed={group === "all"}
            data-testid="group-chip-all"
            onClick={() => onGroup("all")}
          >
            全部
          </button>
          {groups.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`chip${group === item.key ? " is-active" : ""}`}
              aria-pressed={group === item.key}
              data-testid={`group-chip-${item.key}`}
              onClick={() => onGroup(item.key)}
            >
              {item.key}
              <span className="chip-count">{item.total}</span>
            </button>
          ))}
        </div>
        <span className="muted filter-note" data-testid="role-note">{roleNote}</span>
      </div>

      <div className="filter-row">
        <span className="filter-label">时间范围</span>
        <div className="segmented" role="tablist" aria-label="时间范围">
          {RANGE_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={preset === item.key}
              className={`seg-item${preset === item.key ? " is-active" : ""}`}
              data-testid={`range-tab-${item.key}`}
              onClick={() => onPreset(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {preset === "custom" ? (
          <div className="date-range" data-testid="custom-range">
            <label>
              起
              <input
                type="date"
                value={customStart}
                data-testid="custom-start"
                onChange={(event) => onCustomStart(event.target.value)}
              />
            </label>
            <label>
              止
              <input
                type="date"
                value={customEnd}
                data-testid="custom-end"
                onChange={(event) => onCustomEnd(event.target.value)}
              />
            </label>
          </div>
        ) : null}
        <span className="range-text" data-testid="range-text">{rangeText}</span>

        <label className="switch" data-testid="compare-toggle">
          <input
            type="checkbox"
            checked={compare}
            data-testid="compare-switch"
            aria-label="对比上一周期"
            onChange={(event) => onCompare(event.target.checked)}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
          <span className="switch-label">对比上一周期</span>
        </label>
      </div>

      <div className="filter-row demo-row">
        <span className="filter-label">原型状态</span>
        <div className="segmented segmented-sm" role="tablist" aria-label="原型状态">
          {DEMO_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={demo === item.key}
              className={`seg-item${demo === item.key ? " is-active" : ""}`}
              data-testid={`demo-tab-${item.key}`}
              onClick={() => onDemo(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="muted filter-note">
          空态：把时间范围切到没有线索的区间；样本不足：本月仅 8 条线索；加载与报错由右侧按钮切换。
        </span>
      </div>
    </section>
  );
}
