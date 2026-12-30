-- 접수경로 수정은 고객관리부만(사용자 결정, 2026-12-30)
INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'LEAD.SOURCE', 'LEAD.SOURCE')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'TEAM_CS' AND p."code" = 'LEAD.SOURCE'
ON CONFLICT DO NOTHING;

UPDATE "role" SET "description" = '접수 취소, 접수경로 수정' WHERE "code" = 'TEAM_CS';
