-- 접수마다 그때의 고객명(CUST-01) — 같은 번호로 다른 사람이 다시 접수해도 지난 접수·계약서의 이름이 바뀌지 않게.
-- 비어 있으면 고객 원장의 이름과 같다는 뜻(옛 접수 수십만 건을 모두 채우지 않으려고).
ALTER TABLE "lead" ADD COLUMN "customer_name" TEXT;
CREATE INDEX "lead_customer_name_trgm_idx" ON "lead" USING GIN ("customer_name" gin_trgm_ops);

-- 고객 원장의 이름이 바뀌면, 이름이 비어 있던 그 고객의 접수에 바뀌기 전 이름을 남긴다
CREATE FUNCTION keep_lead_customer_name() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "lead" SET "customer_name" = OLD."name"
   WHERE "customer_id" = OLD."id" AND "customer_name" IS NULL;
  RETURN NULL;
END $$;
CREATE TRIGGER customer_name_keep AFTER UPDATE OF "name" ON "customer"
  FOR EACH ROW WHEN (OLD."name" IS DISTINCT FROM NEW."name")
  EXECUTE FUNCTION keep_lead_customer_name();
