-- 자재 — 지점이 스스로 등록한 자재(비면 본사 자재), 재고는 지점마다 따로 센다
ALTER TABLE "material" ADD COLUMN "org_unit_id" UUID;
CREATE INDEX "material_org_unit_id_idx" ON "material"("org_unit_id");
DROP INDEX IF EXISTS "stock_movement_material_id_idx";
CREATE INDEX "stock_movement_material_id_org_unit_id_idx" ON "stock_movement"("material_id", "org_unit_id");

-- 가맹점 역할 — 대시보드·작업관리·마감 캘린더(보기)·접수·정산 관리·자재/재고에 쓰는 권한만 남긴다
DELETE FROM "role_permission" rp USING "role" r, "permission" p
WHERE rp."role_id" = r."id" AND rp."permission_id" = p."id" AND r."code" = 'FRANCHISE'
  AND p."code" NOT IN (
    'ORG_UNIT.READ', 'CUSTOMER.READ', 'PRODUCT.READ', 'CBM_ITEM.READ',
    'LEAD.READ', 'LEAD.CREATE', 'LEAD.UPDATE', 'LEAD.DELETE',
    'ESTIMATE.READ', 'ESTIMATE.CREATE', 'ESTIMATE.UPDATE', 'ESTIMATE.DELETE',
    'CONTRACT.READ', 'PAYMENT.READ', 'WORK_ORDER.READ', 'SETTLEMENT.READ',
    'MATERIAL.READ', 'MATERIAL.CREATE', 'MATERIAL.UPDATE', 'MATERIAL.DELETE',
    'MATERIAL_ORDER.READ', 'MATERIAL_ORDER.CREATE', 'MATERIAL_ORDER.UPDATE', 'MATERIAL_ORDER.DELETE',
    'STATS.READ'
  );
INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'FRANCHISE'
  AND p."code" IN ('SETTLEMENT.READ', 'MATERIAL.CREATE', 'MATERIAL.UPDATE', 'MATERIAL.DELETE')
ON CONFLICT DO NOTHING;
