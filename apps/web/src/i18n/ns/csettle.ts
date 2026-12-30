// 고객 정산 — 입금확인·미수금·월별 입금을 한 메뉴의 탭으로
import { defineNs } from './define';

export default defineNs({
  ko: { deposits: '입금확인', receivables: '미수금', monthly: '월별 입금' },
  en: { deposits: 'Payments', receivables: 'Outstanding', monthly: 'Monthly inflow' },
  zh: { deposits: '入账确认', receivables: '应收未收', monthly: '每月入账' },
});
