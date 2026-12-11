export type Channel = "行业展会" | "商会推荐" | "官网表单" | "老会员转介" | "公众号" | "陌生拜访";
export type SpaceType = "独立办公室" | "联合工位" | "会议活动空间" | "展厅" | "整层定制";
export type OwnerName = "张岚" | "陈骏" | "李萌" | "周恺" | "许妍" | "杜衡";
export type LossReason = "无需求" | "预算不符" | "已选竞品" | "联系不上" | "其他";

/** 一条虚构招商线索；stage 为已到达的最深层级（0 线索 … 5 已签约）。 */
export interface Lead {
  id: string;
  name: string;
  owner: OwnerName;
  channel: Channel;
  spaceType: SpaceType;
  createdAt: string;
  stage: number;
  /** 进入第 0…stage 层的日期，单调不减。 */
  stageEntered: string[];
  lostAt: string | null;
  lostReason: LossReason | null;
  signedAt: string | null;
  note: string;
}

export type DimensionKey = "channel" | "spaceType" | "owner";
export type Role = "supervisor" | "salesperson";
export type RangePreset = "month" | "quarter" | "custom";
export type DemoState = "live" | "loading" | "error";

export interface DateRange {
  start: string;
  end: string;
}
