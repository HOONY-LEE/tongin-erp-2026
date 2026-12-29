-- '본사 직원' 공통 권한 줄이기 — 정산은 경영관리·가맹팀, 남의 휴가·근태와 메뉴 구성은 경영관리팀만.
-- 본인 휴가·근태 신청은 권한 없이 되므로 그대로다. 먼저 맡은 팀에 주고, 그다음 공통 그룹에서 뺀다.
INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "role" r
JOIN "permission" p ON
  (r."code" = 'TEAM_MGMT' AND p."code" ~ '^(SETTLEMENT|LEAVE|ATTENDANCE|MENU)\.(READ|CREATE|UPDATE|DELETE|IMPORT)$')
  OR (r."code" = 'TEAM_FRANCHISE' AND p."code" ~ '^SETTLEMENT\.(READ|CREATE|UPDATE|DELETE)$')
ON CONFLICT DO NOTHING;

-- 팀 권한 그룹이 있을 때만 뺀다 — 맡을 사람이 없어지지 않게
DELETE FROM "role_permission" rp
USING "role" r, "permission" p
WHERE rp."role_id" = r."id" AND rp."permission_id" = p."id"
  AND r."code" = 'HQ_STAFF'
  AND p."code" ~ '^(SETTLEMENT|LEAVE|ATTENDANCE|MENU)\.'
  AND EXISTS (SELECT 1 FROM "role" WHERE "code" = 'TEAM_MGMT');

UPDATE "role" SET "description" = '본사 공통 업무(계정·권한·인사·조직 수정, 정산, 남의 휴가·근태, 메뉴 구성 제외), 전사 데이터'
WHERE "code" = 'HQ_STAFF';
UPDATE "role" SET "description" = '정산, 인사(인사·평가·휴가·근태 정책, 결재 양식·결재선), 총무(계약·자산 관리·공간 예약), 전사 공지 작성, 메뉴 구성'
WHERE "code" = 'TEAM_MGMT';
UPDATE "role" SET "description" = '지점 관리 기록(점검·불법영업·보험·소송·재계약), 지점 정산, 지점 공지'
WHERE "code" = 'TEAM_FRANCHISE';
