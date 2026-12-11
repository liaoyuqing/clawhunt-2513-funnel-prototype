import { Button, Drawer } from "tdesign-react";
import type { Lead } from "../lib/types";
import { leadDwellDays } from "../lib/funnel";
import { STAGES } from "../lib/stages";
import { REFERENCE_DATE } from "../lib/date";

interface DrillDrawerProps {
  visible: boolean;
  stage: number | null;
  leads: Lead[];
  dimensionLabel: string;
  groupLabel: string;
  rangeText: string;
  onClose: () => void;
  onOpenLead: (lead: Lead) => void;
}

export function DrillDrawer(props: DrillDrawerProps) {
  const { visible, stage, leads, dimensionLabel, groupLabel, rangeText, onClose, onOpenLead } = props;
  const stageInfo = stage === null ? null : STAGES[stage];

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      size="large"
      footer={
        <div className="drawer-footer">
          <span className="muted">
            共 {leads.length} 条线索 · {rangeText}
          </span>
          <Button theme="default" variant="outline" onClick={onClose} data-testid="drill-close">
            关闭
          </Button>
        </div>
      }
      header={
        <div className="drawer-head">
          <h2 data-testid="drill-title">
            {stageInfo ? `${stageInfo.name} · 线索明细` : "线索明细"}
          </h2>
          <p className="muted" data-testid="drill-context">
            {dimensionLabel}：{groupLabel} · {rangeText} · 按进入该层日期倒序
          </p>
        </div>
      }
    >
      <div data-testid="drill-drawer">
        {stageInfo ? (
          <div className="drill-note">
            <strong>{stageInfo.name} 计算口径</strong>
            <span>{stageInfo.definition}</span>
          </div>
        ) : null}
        {leads.length === 0 ? (
          <p className="empty-inline" data-testid="drill-empty">该层当前没有线索。</p>
        ) : (
          <table className="drill-table" data-testid="drill-table">
            <thead>
              <tr>
                <th scope="col">线索名称</th>
                <th scope="col">负责人</th>
                <th scope="col">进入该层日期</th>
                <th scope="col">停留天数</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                const dwell = stage === null ? null : leadDwellDays(lead, stage, REFERENCE_DATE);
                return (
                  <tr key={lead.id} data-testid="drill-row">
                    <td>
                      <span className="lead-name">{lead.name}</span>
                      <span className="lead-id">{lead.id}</span>
                    </td>
                    <td>{lead.owner}</td>
                    <td>{stage === null ? "—" : lead.stageEntered[stage]}</td>
                    <td data-testid="drill-dwell">{dwell === null ? "—" : `${dwell} 天`}</td>
                    <td>
                      <button
                        type="button"
                        className="link-btn"
                        data-testid={`drill-detail-${lead.id}`}
                        onClick={() => onOpenLead(lead)}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Drawer>
  );
}
