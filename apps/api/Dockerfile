# 통인 ERP API — pnpm 워크스페이스 + Prisma 프로덕션 이미지
# 빌드: 저장소 루트에서  docker build -f apps/api/Dockerfile -t tongin-api .

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# ── 의존성 ──
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

# ── 빌드 ──
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY . .
# prisma generate 는 스키마의 env("DATABASE_URL") 을 검증하므로 값이 있어야 통과한다.
# 실제 접속은 하지 않으니 자리표시자면 충분하다 — 진짜 값은 런타임에 주입된다.
ENV DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder"
RUN pnpm --filter @tongin/shared build \
  && pnpm --filter @tongin/api exec prisma generate \
  && pnpm --filter @tongin/api exec nest build

# ── 실행 ──
FROM base AS runner
ENV NODE_ENV=production
# 계약서를 사진으로 만들어 문자(MMS)에 붙인다 — 크롬과 문서 글꼴(Pretendard)
RUN apk add --no-cache chromium fontconfig
COPY apps/api/assets/fonts /usr/share/fonts/pretendard
RUN fc-cache -f
ENV CHROMIUM_PATH=/usr/bin/chromium
# 마이그레이션(prisma migrate deploy)을 컨테이너 시작 시 돌리므로 prisma CLI가 필요하다
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/shared/package.json ./packages/shared/
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
# AI 보고서 PDF용 한글 글꼴(Pretendard, OFL) — dist/ai/report-file.js가 ../../assets/fonts에서 읽는다
COPY --from=build /app/apps/api/assets ./apps/api/assets
COPY --from=build /app/apps/api/package.json ./apps/api/
COPY --from=build /app/package.json ./

WORKDIR /app/apps/api
EXPOSE 3001
# 배포마다 스키마를 맞춘 뒤 기동 — 마이그레이션 실패 시 기동하지 않는다(부분 적용 방지).
# 데모 데이터는 서버를 띄운 뒤 뒤에서 '버전마다 한 번'만 넣는다(prisma/seed-demo-once.ts, DEMO_SEED=off로 끔)
# 시연 DB 리셋(리셋 버전마다 한 번, prisma/reset-demo-once.ts)은 마이그레이션보다 먼저 — DEMO_RESET=on 일 때만 지운다
CMD ["sh", "-c", "npx tsx prisma/reset-demo-once.ts && npx prisma migrate deploy && (npx tsx prisma/seed-demo-once.ts &) && node dist/main.js"]
