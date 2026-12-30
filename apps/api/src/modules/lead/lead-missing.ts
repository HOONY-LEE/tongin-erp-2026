import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';

/** 고객에게 다시 확인할 것 — 출발지·도착지가 비었거나 덜 적힘, 이사일 없음 */
export type LeadMissing = 'from' | 'fromPart' | 'to' | 'toPart' | 'date';

/**
 * 계약 전 접수 가운데 주소·이사일을 다시 확인해야 하는 것.
 * 번지·건물번호(숫자)가 하나도 없는 주소('경기도 과천시')는 '덜 적힘'으로 본다.
 * 청소·케어처럼 옮기는 곳이 없는 상품은 도착지를 보지 않는다.
 */
export async function missingLeads(prisma: PrismaService, orgIds: string[] | null) {
  const scope =
    orgIds === null ? Prisma.empty : Prisma.sql`AND org_unit_id = ANY(${orgIds}::uuid[])`;
  const rows = await prisma.$queryRaw<{ id: string; f: string; t: string; d: boolean }[]>`
    SELECT * FROM (
      SELECT id,
        CASE WHEN trim(coalesce(from_addr, '')) = '' THEN 'from'
             WHEN concat(from_addr, from_addr_detail) !~ '[0-9]' THEN 'fromPart' ELSE '' END f,
        CASE WHEN service_line IN ('LIVING', 'CARE') THEN ''
             WHEN trim(coalesce(to_addr, '')) = '' THEN 'to'
             WHEN concat(to_addr, to_addr_detail) !~ '[0-9]' THEN 'toPart' ELSE '' END t,
        move_date IS NULL d
      FROM lead
      WHERE status IN ('RECEIVED', 'CONSULT_TOSS', 'QUOTED', 'CONTRACT_PENDING') ${scope}
    ) x WHERE f <> '' OR t <> '' OR d`;
  return new Map(
    rows.map((r) => [r.id, [r.f, r.t, r.d ? 'date' : ''].filter(Boolean) as LeadMissing[]]),
  );
}
