-- 상담 설정(전화 응대 방식·시간표·안내 멘트) + 고치는 권한(CS.SETTING)과 '상담 설정' 그룹
-- 사람을 그룹에 넣는 일은 계정·권한 화면(또는 운영 작업)에서 한다. 슈퍼관리자는 원래 된다.
CREATE TABLE "cs_setting" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cs_setting_pkey" PRIMARY KEY ("id")
);

INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'CS.SETTING', 'CS.SETTING')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role" ("id", "code", "name", "description", "is_system", "field_app", "sort_order")
VALUES (gen_random_uuid(), 'CS_SETTING_MANAGER', '상담 설정',
        '상담 콘솔의 전화 응대 시간(사람·AI), AI 전화 문구, 안내 멘트를 바꾼다', false, false, 56)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'CS_SETTING_MANAGER' AND p."code" = 'CS.SETTING'
ON CONFLICT DO NOTHING;
