-- 이사일 마감: '마감 예정'은 쓰지 않는다(마감이거나 아니거나) — 남은 마감 예정은 지운다
DELETE FROM "move_closure" WHERE "kind" = 'SOON';

-- 마감 걸기·풀기 권한(LEAD.CLOSURE) — 지점장(가맹점 그룹)은 자기 지점, '배정·마감 관리' 그룹(본부장)은 전체.
-- 본사 직원 그룹에는 주지 않는다(상담원은 마감을 보기만).
-- 지점에 넘기기 권한(LEAD.TOSS) — 본사 직원·'배정·마감 관리' 그룹.
-- 사람을 그룹에 넣는 일은 계정·권한 화면(또는 운영 작업)에서 한다.
INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'LEAD.CLOSURE', 'LEAD.CLOSURE'),
       (gen_random_uuid(), 'LEAD.TOSS', 'LEAD.TOSS')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role" ("id", "code", "name", "description", "is_system", "field_app", "sort_order")
VALUES (gen_random_uuid(), 'DISPATCH_MANAGER', '배정·마감 관리',
        '본사 접수를 지점에 넘기고(반려 건 재배정 포함) 모든 지점의 이사일 마감을 건다', false, false, 55)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "role" r, "permission" p
WHERE (r."code" = 'DISPATCH_MANAGER' AND p."code" IN ('LEAD.CLOSURE', 'LEAD.TOSS'))
   OR (r."code" = 'FRANCHISE' AND p."code" = 'LEAD.CLOSURE')
   OR (r."code" = 'HQ_STAFF' AND p."code" = 'LEAD.TOSS')
ON CONFLICT DO NOTHING;

-- 가맹상호이용료 옵션
CREATE TABLE "royalty_plan" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(14,0) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 100,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "royalty_plan_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "franchise_info" ADD COLUMN "royalty_plan_id" UUID;
ALTER TABLE "franchise_info" ADD CONSTRAINT "franchise_info_royalty_plan_id_fkey" FOREIGN KEY ("royalty_plan_id") REFERENCES "royalty_plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 기본 옵션(대표님께 들은 예) — 화면에서 고친다
INSERT INTO "royalty_plan" ("id", "name", "amount", "sort_order") VALUES
  (gen_random_uuid(), '지방', 800000, 10),
  (gen_random_uuid(), '수도권', 1000000, 20),
  (gen_random_uuid(), '강남·서초', 1500000, 30);
