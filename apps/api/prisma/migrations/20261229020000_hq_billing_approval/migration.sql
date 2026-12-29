-- '본사 직원' 공통 권한 줄이기(2) — 계약 삭제·결재 양식·결재선 관리는 경영관리팀, 청구 등록·수정·삭제는 경영관리·가맹팀만.
-- 청구 조회와 결재 올리기·처리는 그대로다. 먼저 맡은 팀에 주고, 그다음 공통 그룹에서 뺀다.
INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "role" r
JOIN "permission" p ON
  (r."code" = 'TEAM_MGMT' AND p."code" IN ('CONTRACT.DELETE', 'APPROVAL.MANAGE'))
  OR (r."code" IN ('TEAM_MGMT', 'TEAM_FRANCHISE')
      AND p."code" IN ('BILLING.CREATE', 'BILLING.UPDATE', 'BILLING.DELETE'))
ON CONFLICT DO NOTHING;

-- 팀 권한 그룹이 있을 때만 뺀다 — 맡을 사람이 없어지지 않게
DELETE FROM "role_permission" rp
USING "role" r, "permission" p
WHERE rp."role_id" = r."id" AND rp."permission_id" = p."id"
  AND r."code" = 'HQ_STAFF'
  AND p."code" IN ('CONTRACT.DELETE', 'APPROVAL.MANAGE', 'BILLING.CREATE', 'BILLING.UPDATE', 'BILLING.DELETE')
  AND EXISTS (SELECT 1 FROM "role" WHERE "code" = 'TEAM_MGMT');

UPDATE "role" SET "description" = '본사 공통 업무(계정·권한·인사·조직 수정, 정산, 청구 수정, 계약 삭제, 결재 양식, 남의 휴가·근태, 메뉴 구성 제외), 전사 데이터'
WHERE "code" = 'HQ_STAFF';
UPDATE "role" SET "description" = '정산·청구, 인사(인사·평가·휴가·근태 정책, 결재 양식·결재선), 총무(계약·자산 관리·공간 예약), 계약 삭제, 전사 공지 작성, 메뉴 구성'
WHERE "code" = 'TEAM_MGMT';
UPDATE "role" SET "description" = '지점 관리 기록(점검·불법영업·보험·소송·재계약), 지점 정산·청구, 지점 공지'
WHERE "code" = 'TEAM_FRANCHISE';
