/**
 * 접수마다 그때의 고객명(lead.customer_name) — 같은 번호로 다른 사람이 접수해도 지난 건의 이름은 그대로다.
 * 비어 있으면 고객 원장의 이름과 같다. 접수·견적·계약·문자에 이름을 쓸 때는 customer.name을 바로 쓰지 말고 이걸 쓴다.
 */
type Named = { name: string } | null | undefined;

/** 접수의 고객명 */
export const leadName = (l: { customerName: string | null; customer: Named }): string | null =>
  l.customerName ?? l.customer?.name ?? null;

/** 접수에 딸린 문서(견적·계약 …)의 고객명 */
export const docName = (d: {
  lead: { customerName: string | null } | null;
  customer: Named;
}): string | null => d.lead?.customerName ?? d.customer?.name ?? null;

/** 접수를 그대로 돌려줄 때 — customer.name을 그 접수의 이름으로 바꿔 준다 */
export const withLeadName = <T extends { customerName: string | null; customer: Named }>(
  l: T,
): T =>
  l.customerName && l.customer ? { ...l, customer: { ...l.customer, name: l.customerName } } : l;
