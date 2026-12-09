-- 플래너 담당 영역(시·군·구 → 본사 플래너)
-- CreateTable
CREATE TABLE "planner_territory" (
    "id" UUID NOT NULL,
    "sido" TEXT NOT NULL,
    "sigungu" TEXT NOT NULL,
    "employee_id" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "planner_territory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "planner_territory_employee_id_idx" ON "planner_territory"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "planner_territory_sido_sigungu_key" ON "planner_territory"("sido", "sigungu");

-- AddForeignKey
ALTER TABLE "planner_territory" ADD CONSTRAINT "planner_territory_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

