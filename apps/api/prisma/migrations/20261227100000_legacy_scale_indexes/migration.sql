-- 옛 CS 자료(접수 45만·문자 138만 건)를 넣어도 화면이 느려지지 않게 — 자주 찾는 칸에 색인
CREATE INDEX "lead_customer_id_idx" ON "lead"("customer_id");
CREATE INDEX "lead_created_at_idx" ON "lead"("created_at");
CREATE INDEX "lead_move_date_idx" ON "lead"("move_date");
CREATE INDEX "contract_lead_id_idx" ON "contract"("lead_id");
CREATE INDEX "contract_customer_id_idx" ON "contract"("customer_id");
CREATE INDEX "contract_signed_at_idx" ON "contract"("signed_at");
CREATE INDEX "estimate_customer_id_idx" ON "estimate"("customer_id");
CREATE INDEX "work_order_lead_id_idx" ON "work_order"("lead_id");
CREATE INDEX "cs_call_customer_id_received_at_idx" ON "cs_call"("customer_id", "received_at");
CREATE INDEX "cs_sms_at_idx" ON "cs_sms"("at");

-- 이름·번호·주소 일부로 찾기(ILIKE '%…%')용 색인
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "customer_name_trgm_idx" ON "customer" USING gin ("name" gin_trgm_ops);
CREATE INDEX "customer_phone_primary_trgm_idx" ON "customer" USING gin ("phone_primary" gin_trgm_ops);
CREATE INDEX "lead_from_addr_trgm_idx" ON "lead" USING gin ("from_addr" gin_trgm_ops);
CREATE INDEX "lead_lead_no_trgm_idx" ON "lead" USING gin ("lead_no" gin_trgm_ops);
CREATE INDEX "lead_legacy_no_trgm_idx" ON "lead" USING gin ("legacy_no" gin_trgm_ops);
