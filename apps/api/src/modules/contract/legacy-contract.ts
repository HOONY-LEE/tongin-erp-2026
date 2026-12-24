import type { Prisma } from '@prisma/client';

/**
 * 미수금 계산에서 빼는 계약 — 옛 CS에서 옮겨 온, 이미 끝난(완료·옛 미종결) 계약.
 * 옛 CS에는 잔금 입금이 거의 적혀 있지 않아 그대로 세면 끝난 이사가 전부 미수금이 된다.
 * 아직 진행 중인 옛 계약은 그대로 센다. (SQL로 셀 때는 stats.service.ts의 같은 조건)
 */
export const NOT_OLD_CLOSED = {
  NOT: { legacyNo: { not: null }, lead: { status: { in: ['DONE', 'UNCLOSED', 'CANCELED'] } } },
} satisfies Prisma.ContractWhereInput;
