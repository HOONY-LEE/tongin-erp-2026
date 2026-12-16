-- 업무 흐름 답을 사람마다 따로(댓글처럼). 예전 하나짜리 답은 그 답을 적은 사람의 글로 옮긴다(옛 표는 그대로 둔다)
CREATE TABLE "flow_comment" (
    "id" UUID NOT NULL,
    "qid" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "author_id" UUID,
    "author_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "flow_comment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "flow_comment_qid_created_at_idx" ON "flow_comment"("qid", "created_at");

INSERT INTO "flow_comment" ("id", "qid", "answer", "author_id", "author_name", "created_at", "updated_at")
SELECT gen_random_uuid(), "qid", "answer", "updated_by", "updated_by_name", "updated_at", "updated_at"
FROM "flow_answer";
