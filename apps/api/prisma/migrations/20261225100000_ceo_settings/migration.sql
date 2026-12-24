-- 배정 규칙(자동·수동 시간, 반려 가능 시간)과 수수료 설정(토스수수료·이사수수료 구간표)은 대표 권한으로(사용자 결정, 2026-12-24)
-- 새 권한 SETTLEMENT.SETTING(수수료 설정 저장) — 정산 수정(SETTLEMENT.UPDATE)과 따로
INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'SETTLEMENT.SETTING', 'SETTLEMENT.SETTING')
ON CONFLICT ("code") DO NOTHING;

-- 대표(CEO) 그룹에 두 권한
INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'CEO' AND p."code" IN ('LEAD.ASSIGN_RULE', 'SETTLEMENT.SETTING')
ON CONFLICT DO NOTHING;

-- 배정 관리는 이제 대표만 — '마감 관리' 그룹(본부장)에서는 뺀다(마감 걸기·풀기는 그대로)
DELETE FROM "role_permission"
WHERE "role_id" IN (SELECT "id" FROM "role" WHERE "code" = 'DISPATCH_MANAGER')
  AND "permission_id" IN (SELECT "id" FROM "permission" WHERE "code" = 'LEAD.ASSIGN_RULE');
