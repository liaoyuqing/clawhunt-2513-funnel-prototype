import type { Lead } from "../lib/types";
import { leadDwellDays, statusIndex } from "../lib/funnel";
import { STAGES } from "../lib/stages";

interface LeadDetailViewProps {
  lead: Lead;
  reference: string;
  onBack: () => void;
}

export function LeadDetailView(props: LeadDetailViewProps) {
  const { lead, reference, onBack } = props;
  const currentStage = statusIndex(lead);
  const stageInfo = STAGES[currentStage];
  const dwell = leadDwellDays(lead, currentStage, reference);

  return (
    <div className="detail-page" data-testid="lead-detail">
      <button type="button" className="link-btn back-btn" data-testid="detail-back" onClick={onBack}>
        ← 返回招商漏斗
      </button>
      <header className="detail-head">
        <div>
          <p className="crumb">业务员工作台 / 招商漏斗 / 线索详情</p>
          <h1 data-testid="detail-name">{lead.name}</h1>
          <p className="muted">
            {lead.id} · 负责人 {lead.owner} · 当前层级 {stageInfo.name}
          </p>
        </div>
        <span className="stage-tag">{stageInfo.name}</span>
      </header>

      <section className="card">
        <h2>线索档案</h2>
        <dl className="detail-grid">
          <div>
            <dt>负责人</dt>
            <dd data-testid="detail-owner">{lead.owner}</dd>
          </div>
          <div>
            <dt>来源渠道</dt>
            <dd>{lead.channel}</dd>
          </div>
          <div>
            <dt>意向空间类型</dt>
            <dd>{lead.spaceType}</dd>
          </div>
          <div>
            <dt>线索创建日期</dt>
            <dd>{lead.createdAt}</dd>
          </div>
          <div>
            <dt>当前层停留天数</dt>
            <dd data-testid="detail-dwell">{dwell === null ? "—" : `${dwell} 天`}</dd>
          </div>
          <div>
            <dt>流失原因</dt>
            <dd>{lead.lostReason ?? "—"}</dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <h2>阶段轨迹</h2>
        <ol className="timeline">
          {STAGES.map((stage, index) => {
            const entered = lead.stageEntered[index];
            const reached = Boolean(entered);
            return (
              <li key={stage.key} className={reached ? "is-reached" : ""}>
                <span className="timeline-dot" aria-hidden="true" />
                <div className="timeline-body">
                  <strong>{stage.name}</strong>
                  <span className="muted">{reached ? `进入日期 ${entered}` : "尚未到达"}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="card">
        <h2>最近跟进</h2>
        <p>{lead.note}</p>
        <p className="unit-note">
          本页是原型中的线索详情页，字段与漏斗使用同一份虚构数据；真实实现中由此跳转 CRM 线索档案。
        </p>
      </section>
    </div>
  );
}
