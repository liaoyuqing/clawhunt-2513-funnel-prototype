import { Button, Loading } from "tdesign-react";

interface EmptyStateProps {
  onReset: () => void;
}

export function EmptyState(props: EmptyStateProps) {
  return (
    <section className="card state-card" data-testid="state-empty" aria-live="polite">
      <div className="state-illustration" aria-hidden="true">0</div>
      <h2>所选时间范围暂无线索</h2>
      <p className="muted">
        当前筛选条件下没有新建线索，漏斗与流失分析均无数据。可切换时间范围或清空分组后再看。
      </p>
      <Button theme="primary" onClick={props.onReset} data-testid="empty-reset">
        回到本季度
      </Button>
    </section>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

export function ErrorState(props: ErrorStateProps) {
  return (
    <section className="card state-card" data-testid="state-error" role="alert">
      <div className="state-illustration is-error" aria-hidden="true">!</div>
      <h2>漏斗数据加载失败</h2>
      <p className="muted" data-testid="error-message">{props.message}</p>
      <p className="unit-note">
        原型内点击重试会重新读取本地虚构数据；真实实现中应由接口重试并记录错误码。
      </p>
      <Button theme="primary" onClick={props.onRetry} data-testid="error-retry">
        重试
      </Button>
    </section>
  );
}

export function LoadingState() {
  return (
    <section className="card state-card" data-testid="state-loading" aria-busy="true">
      <Loading size="large" text="正在加载漏斗数据" />
      <p className="muted">按当前维度、时间范围与角色权限汇总六层数量。</p>
    </section>
  );
}
