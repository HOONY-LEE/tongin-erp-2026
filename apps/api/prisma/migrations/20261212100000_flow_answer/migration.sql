-- 업무 흐름 확인 질문의 답
-- CreateTable
CREATE TABLE "flow_answer" (
    "qid" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "updated_by" UUID,
    "updated_by_name" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_answer_pkey" PRIMARY KEY ("qid")
);
