-- 상담 설정 권한 코드를 상담 콘솔 권한 묶음으로(CS.SETTING → CS_CALL.SETTING). 그룹 연결은 그대로 따라간다
UPDATE "permission" SET "code" = 'CS_CALL.SETTING', "name" = 'CS_CALL.SETTING'
WHERE "code" = 'CS.SETTING'
  AND NOT EXISTS (SELECT 1 FROM "permission" WHERE "code" = 'CS_CALL.SETTING');

INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'CS_CALL.SETTING', 'CS_CALL.SETTING')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'CS_SETTING_MANAGER' AND p."code" = 'CS_CALL.SETTING'
ON CONFLICT DO NOTHING;
