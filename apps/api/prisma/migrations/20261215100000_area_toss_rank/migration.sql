-- 지역별 토스 순위(시·군·구 또는 동마다 1순위·2순위… 가맹점/본사 플래너) + 접수의 출발지 동
ALTER TABLE "lead" ADD COLUMN "from_dong" TEXT;

CREATE TABLE "area_toss_rank" (
    "id" UUID NOT NULL,
    "sido" TEXT NOT NULL,
    "sigungu" TEXT NOT NULL,
    "dong" TEXT NOT NULL DEFAULT '',
    "rank" INTEGER NOT NULL,
    "org_unit_id" UUID,
    "employee_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "area_toss_rank_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "area_toss_rank_sido_sigungu_dong_rank_key" ON "area_toss_rank"("sido", "sigungu", "dong", "rank");
CREATE INDEX "area_toss_rank_org_unit_id_idx" ON "area_toss_rank"("org_unit_id");
CREATE INDEX "area_toss_rank_employee_id_idx" ON "area_toss_rank"("employee_id");

ALTER TABLE "area_toss_rank" ADD CONSTRAINT "area_toss_rank_org_unit_id_fkey" FOREIGN KEY ("org_unit_id") REFERENCES "org_unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "area_toss_rank" ADD CONSTRAINT "area_toss_rank_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
