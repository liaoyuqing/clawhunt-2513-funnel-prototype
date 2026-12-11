export type Channel = "行业展会" | "商会推荐" | "官网表单" | "老会员转介" | "公众号" | "陌生拜访";
export type SpaceType = "独立办公室" | "联合工位" | "会议活动空间" | "展厅" | "整层定制";
export type OwnerName = "张岚" | "陈骏" | "李萌" | "周恺" | "许妍" | "杜衡";
export type LossReason = "无需求" | "预算不符" | "已选竞品" | "联系不上" | "其他";

/** 一条虚构招商线索；status 为线索当前业务状态，决定它出现在漏斗的前几层。 */
export interface Lead {
  id: string;
  name: string;
  owner: OwnerName;
  channel: Channel;
  spaceType: SpaceType;
  createdAt: string;
  /** new 线索 / valid 有效线索 / contacted 已联系 / viewed 已带看 / quoted 报价中 / signed 已签约。 */
  status: LeadStatus;
  /** 进入第 0…状态层的日期，单调不减，长度 = 状态序号 + 1。 */
  stageEntered: string[];
  lostAt: string | null;
  lostReason: LossReason | null;
  signedAt: string | null;
  note: string;
}

export type DimensionKey = "channel" | "spaceType" | "owner";
/** 线索业务状态，与六层漏斗一一对应；状态是漏斗成员判定的唯一依据。 */
export type LeadStatus = "new" | "valid" | "contacted" | "viewed" | "quoted" | "signed";
export type Role = "supervisor" | "salesperson";
export type RangePreset = "month" | "quarter" | "custom";
export type DemoState = "live" | "loading" | "error";

export interface DateRange {
  start: string;
  end: string;
}
