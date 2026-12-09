-- 배정 순위표(가맹점 순위·본사 플래너 순위)
-- CreateTable
CREATE TABLE "toss_rank" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "org_unit_id" UUID,
    "employee_id" UUID,
    "rank" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "toss_rank_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "toss_rank_kind_rank_idx" ON "toss_rank"("kind", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "toss_rank_kind_org_unit_id_key" ON "toss_rank"("kind", "org_unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "toss_rank_kind_employee_id_key" ON "toss_rank"("kind", "employee_id");

-- AddForeignKey
ALTER TABLE "toss_rank" ADD CONSTRAINT "toss_rank_org_unit_id_fkey" FOREIGN KEY ("org_unit_id") REFERENCES "org_unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "toss_rank" ADD CONSTRAINT "toss_rank_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "lead" ADD COLUMN     "planner_emp_id" UUID;

-- AddForeignKey
ALTER TABLE "lead" ADD CONSTRAINT "lead_planner_emp_id_fkey" FOREIGN KEY ("planner_emp_id") REFERENCES "employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

