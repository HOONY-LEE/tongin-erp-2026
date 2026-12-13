-- AlterTable
ALTER TABLE "product" ADD COLUMN     "estimate_form" TEXT NOT NULL DEFAULT 'HOME';

-- CreateTable
CREATE TABLE "b2b_space" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_eng" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "b2b_space_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "b2b_item" (
    "id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit_cbm" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "b2b_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "b2b_cost_preset" (
    "id" UUID NOT NULL,
    "section" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "spec" TEXT,
    "unit" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "b2b_cost_preset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_b2b" (
    "estimate_id" UUID NOT NULL,
    "client_company" TEXT,
    "client_contact" TEXT,
    "client_phone" TEXT,
    "client_email" TEXT,
    "hq_company" TEXT,
    "hq_contact" TEXT,
    "hq_phone" TEXT,
    "hq_email" TEXT,
    "title" TEXT,
    "employee_count" INTEGER,
    "work_date1" DATE,
    "work_date2" DATE,
    "quote_date" DATE,
    "conditions" TEXT,
    "addresses" JSONB NOT NULL DEFAULT '[]',
    "work_detail1" TEXT,
    "work_detail2" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "estimate_b2b_pkey" PRIMARY KEY ("estimate_id")
);

-- CreateTable
CREATE TABLE "estimate_b2b_space" (
    "id" UUID NOT NULL,
    "estimate_id" UUID NOT NULL,
    "sheet_no" INTEGER NOT NULL,
    "space_code" TEXT,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "estimate_b2b_space_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_b2b_item" (
    "id" UUID NOT NULL,
    "estimate_id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "b2b_item_id" UUID,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit_cbm" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "qty" INTEGER NOT NULL DEFAULT 0,
    "handling" TEXT NOT NULL DEFAULT 'CARRY',
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "estimate_b2b_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_b2b_cost_sheet" (
    "id" UUID NOT NULL,
    "estimate_id" UUID NOT NULL,
    "sheet_no" INTEGER NOT NULL,
    "item_name" TEXT,
    "work_type" TEXT,
    "work_content" TEXT,
    "note" TEXT,
    "overhead_rate" DECIMAL(6,4) NOT NULL DEFAULT 0.05,
    "admin_rate" DECIMAL(6,4) NOT NULL DEFAULT 0.10,
    "profit_rate" DECIMAL(6,4) NOT NULL DEFAULT 0.10,
    "quoted_override" DECIMAL(14,2),

    CONSTRAINT "estimate_b2b_cost_sheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_b2b_cost_row" (
    "id" UUID NOT NULL,
    "sheet_id" UUID NOT NULL,
    "section" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT,
    "spec" TEXT,
    "qty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "unit" TEXT,
    "unit_price" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "estimate_b2b_cost_row_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "b2b_space_code_key" ON "b2b_space"("code");

-- CreateIndex
CREATE UNIQUE INDEX "b2b_item_category_name_key" ON "b2b_item"("category", "name");

-- CreateIndex
CREATE INDEX "estimate_b2b_space_estimate_id_idx" ON "estimate_b2b_space"("estimate_id");

-- CreateIndex
CREATE INDEX "estimate_b2b_item_estimate_id_idx" ON "estimate_b2b_item"("estimate_id");

-- CreateIndex
CREATE INDEX "estimate_b2b_cost_sheet_estimate_id_idx" ON "estimate_b2b_cost_sheet"("estimate_id");

-- CreateIndex
CREATE INDEX "estimate_b2b_cost_row_sheet_id_idx" ON "estimate_b2b_cost_row"("sheet_id");

-- AddForeignKey
ALTER TABLE "estimate_b2b" ADD CONSTRAINT "estimate_b2b_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_b2b_space" ADD CONSTRAINT "estimate_b2b_space_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_b2b_item" ADD CONSTRAINT "estimate_b2b_item_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_b2b_item" ADD CONSTRAINT "estimate_b2b_item_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "estimate_b2b_space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_b2b_cost_sheet" ADD CONSTRAINT "estimate_b2b_cost_sheet_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_b2b_cost_row" ADD CONSTRAINT "estimate_b2b_cost_row_sheet_id_fkey" FOREIGN KEY ("sheet_id") REFERENCES "estimate_b2b_cost_sheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ── 기업이전 기본 자료(옛 전자계약시스템과 같은 목록) ──

-- 공간 종류
INSERT INTO "b2b_space" ("id","code","name","name_eng","sort_order") VALUES
 (gen_random_uuid(),'OFFICE','사무실','office',10),
 (gen_random_uuid(),'MEETING','회의실','meetingRoom',20),
 (gen_random_uuid(),'EXECUTIVE','임원실','executiveRoom',30),
 (gen_random_uuid(),'ARCHIVE','문서고','archive',40),
 (gen_random_uuid(),'STORAGE','창고','storage',50),
 (gen_random_uuid(),'PANTRY','탕비실','pantry',60),
 (gen_random_uuid(),'SERVER','전산실','serverRoom',70),
 (gen_random_uuid(),'ETC','기타','etc',80)
ON CONFLICT ("code") DO NOTHING;

-- 물품 사전(분류 · 물품 · 한 개당 CBM)
INSERT INTO "b2b_item" ("id","category","name","unit_cbm","sort_order") VALUES
 (gen_random_uuid(),'책상','접이식 책상',0.25,101),
 (gen_random_uuid(),'책상','ㅡ형 책상 세트',0.8,102),
 (gen_random_uuid(),'책상','L형 책상 세트',1.33,103),
 (gen_random_uuid(),'책상','회의용 테이블',0.97,104),
 (gen_random_uuid(),'책상','PC + 모니터(듀얼 포함)',0.17,105),
 (gen_random_uuid(),'의자류','개인 의자',0.25,201),
 (gen_random_uuid(),'의자류','회의용 의자(소)',0.97,202),
 (gen_random_uuid(),'의자류','회의용 의자(접이식)',0.1,203),
 (gen_random_uuid(),'의자류','안마의자',1.35,204),
 (gen_random_uuid(),'박스/파티션','개인 물품(소)',0.08,301),
 (gen_random_uuid(),'박스/파티션','일반파티션',0.11,302),
 (gen_random_uuid(),'박스/파티션','블록파티션',0.13,303),
 (gen_random_uuid(),'옷장','1칸 옷장',0.37,401),
 (gen_random_uuid(),'옷장','2칸 옷장',0.67,402),
 (gen_random_uuid(),'공용장','3단 공용장',0.5,501),
 (gen_random_uuid(),'공용장','4단 공용장',0.5,502),
 (gen_random_uuid(),'공용장','5단 공용장',0.67,503),
 (gen_random_uuid(),'공용장','6단 공용장',0.67,504),
 (gen_random_uuid(),'소파','1인용',0.48,601),
 (gen_random_uuid(),'소파','2인용',1.3,602),
 (gen_random_uuid(),'소파','3인용',2.27,603),
 (gen_random_uuid(),'캐비닛, 랙','캐비닛, 경량랙, 중량랙',1.1,701),
 (gen_random_uuid(),'캐비닛, 랙','모빌랙',1,702),
 (gen_random_uuid(),'금고','소형',0.23,801),
 (gen_random_uuid(),'금고','중형',0.6,802),
 (gen_random_uuid(),'금고','대형',0.98,803),
 (gen_random_uuid(),'냉장고','소형',0.37,901),
 (gen_random_uuid(),'냉장고','대형',0.76,902),
 (gen_random_uuid(),'냉장고','초대형(연구실형)',2,903),
 (gen_random_uuid(),'기타','TV(80인치 이하)',0.78,1001),
 (gen_random_uuid(),'기타','공기청정기',0.39,1002),
 (gen_random_uuid(),'기타','문서세단기',0.2,1003),
 (gen_random_uuid(),'기타','복합기',0.29,1004),
 (gen_random_uuid(),'기타','정수기',0.7,1005),
 (gen_random_uuid(),'기타','전자레인지',0.04,1006),
 (gen_random_uuid(),'기타','전자칠판(화이트보드)',0.03,1007)
ON CONFLICT ("category","name") DO NOTHING;

-- 산출내역서 새 장에 미리 넣는 줄
INSERT INTO "b2b_cost_preset" ("id","section","name","spec","unit","sort_order") VALUES
 (gen_random_uuid(),'MATERIAL','포장용 박스','450*430*400','장',10),
 (gen_random_uuid(),'MATERIAL','에어캡','50cm*50m','개',20),
 (gen_random_uuid(),'MATERIAL','포장용 테이프','50mm*50m','개',30),
 (gen_random_uuid(),'MATERIAL','PC 박스','600*410*470','장',40),
 (gen_random_uuid(),'MATERIAL','바구니','610*380*320','개',50),
 (gen_random_uuid(),'MATERIAL','청랩','50cm*500m','롤',60),
 (gen_random_uuid(),'MATERIAL','물품표',NULL,'개',70),
 (gen_random_uuid(),'MATERIAL','보양자재',NULL,'장',80),
 (gen_random_uuid(),'VEHICLE','차량',NULL,'량',10);

-- 기업이전 상품 — 기업이전 접수(B2B_MOVING)의 견적은 이 상품의 B2B 틀로 연다
INSERT INTO "product" ("id","code","name","service_line","pricing_method","estimate_form","is_active")
VALUES (gen_random_uuid(),'P-B2B','기업이전','B2B_MOVING','COST_PLUS','B2B',true)
ON CONFLICT ("code") DO NOTHING;
