-- 통인 FIELD '내 접수 목록' — 담당 직원으로 바로 찾게(옛 CS 45만 건을 전부 훑지 않게)
CREATE INDEX "lead_planner_emp_id_created_at_idx" ON "lead"("planner_emp_id", "created_at");
CREATE INDEX "estimate_estimator_emp_id_idx" ON "estimate"("estimator_emp_id");
