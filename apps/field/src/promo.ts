/**
 * 홍보 자료 목록 — 이름·설명은 i18n(plan.promo.docs / plan.promo.videos).
 * 회사 자료는 본사에서 받는 대로 화면(PromoDoc)에 내용을 넣는다.
 */
export const PROMO_DOCS = ['company', 'products', 'movejeu', 'checklist'] as const;
export type PromoDocKey = (typeof PROMO_DOCS)[number];

/** youtube가 null이면 아직 받지 못한 영상 — '준비 중'으로 보인다 */
export const PROMO_VIDEOS = [
  { key: 'tongin', youtube: 'pGyAOMOC-Ps' },
  { key: 'movejeu', youtube: 'xSwnfd8gzs8' },
  { key: 'standard', youtube: 'rCl971ZSPAc' },
  { key: 'premium', youtube: 'CgBVQoM0DqA' },
  { key: 'storage', youtube: '4HtcjMcG7S4' },
  { key: 'cleaning', youtube: null },
] as const;
