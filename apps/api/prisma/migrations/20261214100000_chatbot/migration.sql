-- 홈페이지 챗봇 상담 내역
-- CreateTable
CREATE TABLE "chat_session" (
    "id" UUID NOT NULL,
    "external_id" TEXT NOT NULL,
    "phone" TEXT,
    "customer_name" TEXT,
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "consent_at" TIMESTAMPTZ(6),
    "consent_version" TEXT,
    "fields" JSONB NOT NULL DEFAULT '{}',
    "customer_id" UUID,
    "lead_id" UUID,
    "cs_call_id" UUID,
    "message_count" INTEGER NOT NULL DEFAULT 0,
    "last_message_at" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "chat_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_message" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "external_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "chat_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chat_session_external_id_key" ON "chat_session"("external_id");

-- CreateIndex
CREATE INDEX "chat_session_phone_idx" ON "chat_session"("phone");

-- CreateIndex
CREATE INDEX "chat_session_last_message_at_idx" ON "chat_session"("last_message_at");

-- CreateIndex
CREATE INDEX "chat_message_session_id_at_idx" ON "chat_message"("session_id", "at");

-- CreateIndex
CREATE UNIQUE INDEX "chat_message_session_id_external_id_key" ON "chat_message"("session_id", "external_id");

-- AddForeignKey
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "chat_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

