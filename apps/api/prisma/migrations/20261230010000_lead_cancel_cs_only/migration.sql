-- 접수 취소(중복 접수 대체 포함)는 고객관리부만(사용자 결정, 2026-12-30)
INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'LEAD.CANCEL', 'LEAD.CANCEL')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role" ("id", "code", "name", "description", "sort_order")
VALUES (gen_random_uuid(), 'TEAM_CS', '고객관리부 업무', '접수 취소', 60)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'TEAM_CS' AND p."code" = 'LEAD.CANCEL'
ON CONFLICT DO NOTHING;

-- 지금 고객관리부 직원 계정에 붙인다(뒤에 들어오는 직원은 계정·권한 화면에서)
INSERT INTO "user_role" ("id", "user_id", "role_id", "data_scope")
SELECT gen_random_uuid(), u."id", r."id", 'ALL'
FROM "app_user" u
JOIN "employee" e ON e."id" = u."employee_id" AND e."resign_date" IS NULL
JOIN "org_unit" o ON o."id" = e."org_unit_id" AND o."code" = 'DEPT-CS'
JOIN "role" r ON r."code" = 'TEAM_CS'
WHERE NOT EXISTS (
  SELECT 1 FROM "user_role" x WHERE x."user_id" = u."id" AND x."role_id" = r."id"
);
