# 홈페이지 챗봇 ↔ 통인 CS Works 연동 개발 문서

> 이 문서 하나로 개발할 수 있게 썼습니다. AI 코딩 도구에 이 문서를 그대로 넣고
> "이 문서대로 홈페이지 챗봇에 CS Works 연동을 만들어 줘"라고 하면 됩니다.
> 문서 판: v1.0 · 2026-12-10

---

## 0. 한눈에 보기

- 홈페이지 챗봇(자연어 대화)의 **대화 내역**과 **접수**를 통인 CS Works로 보냅니다.
- 통인 쪽에서는 이렇게 쓰입니다.
  - **[챗봇 상담]** 메뉴에서 대화를 봅니다.
  - 그 번호로 전화가 오면 **상담 콘솔 이력**에 대화가 바로 뜹니다.
  - 접수하지 않고 나간 고객은 **상담원 콜백 목록**에 자동으로 올라갑니다.
- 호출할 주소는 3개입니다.

| 용도 | 메서드 · 경로 |
|---|---|
| 연결 확인 | `GET /public/chatbot/ping` |
| 대화 저장(이어 붙이기) | `PUT /public/chatbot/sessions/{sessionId}` |
| 접수 | `POST /public/chatbot/intakes` |

- 기본 주소(운영): `https://3-35-185-107.sslip.io/api`
- 명세 화면(Swagger): `https://3-35-185-107.sslip.io/api/public/chatbot/docs`
- 명세 파일(OpenAPI 3): `https://3-35-185-107.sslip.io/api/public/chatbot/openapi.json`

---

## 1. 구조와 보안 (반드시 지킬 것)

```
[고객 브라우저: 챗봇 화면]
        │  (홈페이지 자체 API — 열쇠 없음)
        ▼
[홈페이지 서버]  ── X-Api-Key 붙여서 ──▶  [통인 CS Works API]
```

1. **CS Works API는 홈페이지 서버에서만 부릅니다.** 브라우저 코드(프론트 JS)에서 직접 부르면 안 됩니다. 열쇠가 노출되어 가짜 접수가 들어옵니다.
2. 열쇠(API 키)는 서버 환경변수로 둡니다. 예: `TONGIN_CHATBOT_KEY`. 코드 저장소에 올리지 않습니다.
3. 모든 요청 머리말:
   - `X-Api-Key: <열쇠>`
   - `Content-Type: application/json` (UTF-8)
4. 시각은 ISO 8601에 시간대를 붙입니다. 예: `2026-12-10T09:30:00+09:00`
5. 요청 제한은 IP당 1분에 300번(접수는 30번)입니다. 넘으면 400이 옵니다.
6. **시험 모드**: 머리말 `X-Dry-Run: true`를 붙이면 검사만 하고 아무것도 저장하지 않습니다. 개발과 시험 중에는 항상 붙이세요. 운영 접수가 실제로 생기지 않습니다.

---

## 2. 고객 단계와 처리 (통인 쪽 동작)

| 단계 | 조건 | 통인 쪽 처리 |
|---|---|---|
| ① 대화만 | 연락처를 받지 못하고 끝남 | 기록만 남기고 **90일 뒤 자동 삭제** |
| ② 접수 전 | 연락처와 동의를 받았지만 [접수하기]를 누르지 않음 | 마지막 메시지 뒤 **30분 동안 말이 없으면** 상담원 콜백 목록에 자동으로 올림 |
| ③ 접수 완료 | 확인 카드에서 [접수하기]를 누름 → 접수 API 호출 | 이사 날짜와 출발지가 있으면 **접수 생성**, 없으면 **콜백 목록** |

- **대화가 끝났는지는 통인 쪽이 판단합니다.** 마지막 메시지 뒤 30분입니다.
- 챗봇 쪽은 닫기 버튼을 누르거나 접수를 마쳤을 때 `ended: true`만 보내면 됩니다. 브라우저를 끈 순간은 잡지 않아도 됩니다.

---

## 3. 챗봇 화면 요구사항 (홈페이지 쪽에서 만들 것)

### 3-1. 대화 흐름

```
1. 챗봇 열기 → sessionId 만들기(브라우저 저장소에 보관, 새로고침해도 유지)
2. 자유 대화 (자연어)
   - 고객 말 + 챗봇 답이 한 번 오갈 때마다 → PUT sessions/{sessionId}
   - 대화에서 뽑은 값(날짜·주소 등)은 fields로 같이 보냄
3. 고객이 가격·날짜·견적을 물을 때 → 연락처 요청
   "정확한 견적과 가능한 날짜를 안내해 드리려면 연락처가 필요해요."
   - 개인정보 동의 체크박스(6장 문구) + 이름 + 연락처 입력칸
   - 동의하면 → PUT sessions/{sessionId} (phone, customerName, consent)
4. 필수 항목 중 빈 것만 되묻기 (이사 날짜, 출발지)
   - 대화 안에 달력, 주소 검색(카카오·행안부 도로명) 입력칸을 띄우면 좋음
   - 고객은 말로 해도 되고 칸에 넣어도 됨
5. 확인 카드 표시 (3-2) → 고객이 확인·수정 → [접수하기]
   → POST intakes → 결과 메시지 (4-3)
6. 끝 → PUT sessions/{sessionId} { "ended": true }
```

- **처음부터 연락처를 묻지 않습니다.** 대화를 시작하지 않고 나가는 고객이 늘어납니다.
- 3번에서 고객이 거절해도 대화는 계속합니다. 일반 안내는 할 수 있고, 접수만 못 합니다.

### 3-2. 확인 카드 (접수 직전, 필수)

챗봇이 대화에서 받은 값을 **입력칸에 미리 채운 카드**로 보여 줍니다. 고객이 확인하고 고친 뒤 [접수하기]를 누를 때만 접수 API를 부릅니다.

| 칸 | 필수 | 입력 방식 |
|---|---|---|
| 이름 | ✔ | 글자 |
| 연락처 | ✔ | 숫자(010-0000-0000) |
| 이사 종류 | | 가정 이사 / 기업 이사 |
| 이사 날짜 | ✔* | 달력 |
| 출발지 주소 | ✔* | 주소 검색(시·도부터) + 상세 주소 |
| 도착지 주소 | | 주소 검색 + 상세 주소 |
| 요청 사항 | | 글자(1000자까지) |
| 개인정보 동의 | ✔ | 체크박스(이미 동의했으면 체크된 상태) |

\* 이사 날짜와 출발지가 없어도 접수는 보낼 수 있습니다. 그러면 상담원이 전화로 받습니다(결과 `CALLBACK`). 하지만 되도록 받아 주세요.

- [접수하기]는 두 번 눌리지 않게 처리합니다. 서버도 같은 `sessionId`면 처음 결과를 돌려줍니다.

---

## 4. API 상세

### 4-1. 연결 확인 — `GET /public/chatbot/ping`

```bash
curl -H "X-Api-Key: $TONGIN_CHATBOT_KEY" https://3-35-185-107.sslip.io/api/public/chatbot/ping
```
응답 200: `{ "ok": true, "time": "2026-12-10T00:30:00.000Z" }`

### 4-2. 대화 저장 — `PUT /public/chatbot/sessions/{sessionId}`

- `sessionId`: 홈페이지가 만드는 대화 번호. 영문·숫자·`_ . : -`만, 1~80자. 예: `chat-20261210-a1b2c3d4`
- 처음이면 만들고, 있으면 **새 메시지만 이어 붙입니다.** 같은 메시지 `id`는 다시 보내도 한 번만 저장됩니다.
- 모든 필드는 선택입니다. 보낸 것만 반영됩니다.

| 필드 | 형식 | 설명 |
|---|---|---|
| `messages` | 배열, 200개까지 | 이번에 새로 오간 메시지(전체를 다시 보내도 됨) |
| `messages[].id` | 문자 | 대화 안에서 겹치지 않는 번호(영문·숫자·`_ . : -`, 80자까지). 예: `m1`, `m2` |
| `messages[].role` | `CUSTOMER` \| `BOT` \| `AGENT` | 고객 / 챗봇 / 상담원 |
| `messages[].text` | 문자, 4000자까지 | 내용 |
| `messages[].at` | 시각 | 보낸 시각(없으면 받은 시각) |
| `phone` | 문자 | 연락처. 하이픈 있어도 됨. 숫자 9~11자리. **보내려면 동의 필요** |
| `customerName` | 문자, 50자까지 | 이름 |
| `consent` | 객체 | `{ "agreed": true, "agreedAt": "<시각>", "version": "v1" }` |
| `fields` | 객체 | 대화에서 뽑은 값. 보낼 때마다 **합쳐짐**(빈 값은 무시) |
| `ended` | 참/거짓 | 대화를 마쳤으면 `true` |

`fields` 키:

| 키 | 형식 | 예 |
|---|---|---|
| `moveType` | `HOME` \| `OFFICE` | `HOME` |
| `moveDate` | `YYYY-MM-DD` | `2027-01-15` |
| `fromAddr` | 문자(시·도부터) | `서울특별시 강남구 테헤란로 1` |
| `toAddr` | 문자 | `경기도 성남시 분당구 판교역로 2` |
| `rooms` | 숫자 | `3` |
| `note` | 문자 | `피아노 있음` |

예 — 대화 중:
```json
PUT /public/chatbot/sessions/chat-20261210-a1b2c3d4
{
  "messages": [
    { "id": "m1", "role": "BOT", "text": "안녕하세요, 통인익스프레스입니다. 무엇을 도와드릴까요?", "at": "2026-12-10T09:30:00+09:00" },
    { "id": "m2", "role": "CUSTOMER", "text": "다음 달 15일에 강남에서 분당으로 이사해요", "at": "2026-12-10T09:30:20+09:00" }
  ],
  "fields": { "moveType": "HOME", "moveDate": "2027-01-15", "fromAddr": "서울특별시 강남구" }
}
```

예 — 연락처 받음:
```json
PUT /public/chatbot/sessions/chat-20261210-a1b2c3d4
{
  "phone": "010-1234-5678",
  "customerName": "홍길동",
  "consent": { "agreed": true, "agreedAt": "2026-12-10T09:32:00+09:00", "version": "v1" },
  "messages": [
    { "id": "m3", "role": "BOT", "text": "정확한 견적을 위해 연락처를 남겨 주세요." },
    { "id": "m4", "role": "CUSTOMER", "text": "010-1234-5678 홍길동입니다" }
  ]
}
```

응답 200:
```json
{ "sessionId": "chat-20261210-a1b2c3d4", "messageCount": 4, "hasContact": true, "knownCustomer": false }
```
- `knownCustomer: true`면 예전 이용 고객 번호입니다. "다시 찾아 주셔서 감사해요" 같은 응대에 쓸 수 있습니다.

### 4-3. 접수 — `POST /public/chatbot/intakes`

확인 카드에서 [접수하기]를 누를 때만 부릅니다.

| 필드 | 필수 | 형식 | 설명 |
|---|---|---|---|
| `customerName` | ✔ | 문자, 50자 | 이름 |
| `phone` | ✔ | 문자 | 연락처 |
| `consent` | ✔ | 객체 | `{ "agreed": true, "version": "v1" }` |
| `sessionId` | 권장 | 문자 | 이 접수가 나온 대화. 대화가 접수 메모에 붙고 서로 이어짐 |
| `moveType` | | `HOME` \| `OFFICE` | |
| `moveDate` | | `YYYY-MM-DD` | |
| `fromAddr` | | 문자, 200자 | 출발지 도로명 주소, **시·도부터** |
| `fromAddrDetail` | | 문자, 100자 | 동·호수 |
| `toAddr` | | 문자, 200자 | 도착지 |
| `toAddrDetail` | | 문자, 100자 | |
| `memo` | | 문자, 1000자 | 요청 사항 |

> 주소는 `서울특별시 강남구 …`처럼 시·도부터 보내야 가까운 지점과 담당 플래너가 자동으로 추천됩니다.

예:
```json
POST /public/chatbot/intakes
{
  "sessionId": "chat-20261210-a1b2c3d4",
  "customerName": "홍길동",
  "phone": "010-1234-5678",
  "consent": { "agreed": true, "version": "v1" },
  "moveType": "HOME",
  "moveDate": "2027-01-15",
  "fromAddr": "서울특별시 강남구 테헤란로 1",
  "fromAddrDetail": "101동 1001호",
  "toAddr": "경기도 성남시 분당구 판교역로 2",
  "memo": "피아노 있음"
}
```

응답 200:
```json
{ "result": "LEAD", "leadNo": "RC2612100001", "duplicated": false }
```

| `result` | 뜻 | 고객에게 보여 줄 말(예) |
|---|---|---|
| `LEAD` | 접수 완료 | "접수되었어요(접수번호 RC2612100001). 담당자가 곧 연락드릴게요." |
| `CALLBACK` | 이사 날짜나 출발지가 없어 상담원이 전화 | "상담원이 곧 전화드려 자세히 안내해 드릴게요." |

- `duplicated: true`: 같은 `sessionId`로 이미 접수했습니다. 처음 결과를 그대로 보여 주면 됩니다.

---

## 5. 오류와 다시 보내기

| 코드 | 언제 | 할 일 |
|---|---|---|
| 400 | 값이 잘못됨(동의 없이 연락처, 번호 자리수, 형식, 요청 너무 많음) | `message`를 기록하고 고쳐서 다시. 고객에게는 일반 안내 |
| 401 | 열쇠가 틀림·없음 | 설정 확인(다시 보내도 같음) |
| 5xx, 시간 초과(10초) | 통인 서버 문제 | **같은 내용 그대로** 1초, 3초, 10초 뒤에 다시. 같은 id라 두 번 저장되지 않음 |

오류 응답 모양: `{ "statusCode": 400, "code": "VALIDATION", "message": "연락처는 숫자 9~11자리로 보내 주세요." }`

- **대화 저장이 실패해도 고객과의 대화는 멈추지 않게** 합니다. 뒤에서 조용히 다시 보내면 됩니다.
- 접수가 끝내 실패하면 고객에게 "잠시 뒤 다시 시도해 주세요" 또는 대표번호 안내를 보여 줍니다.

---

## 6. 개인정보 수집·이용 동의 문구 (v1)

연락처를 받을 때 아래 문구와 체크박스를 보여 주고, 동의하면 `consent.version`에 `"v1"`을 보냅니다. 문구가 바뀌면 `v2`로 올립니다.

> **[필수] 개인정보 수집·이용 동의**
>
> 통인익스프레스는 이사 상담과 견적 안내를 위해 아래와 같이 개인정보를 수집·이용합니다.
>
> - **수집 항목**: 이름, 연락처, 이사 날짜, 출발지·도착지 주소, 상담 대화 내용
> - **이용 목적**: 이사 견적 안내, 상담 및 예약 연락, 상담 이력 관리
> - **보유·이용 기간**: 상담 종료 후 **3년**. 계약을 체결한 경우 관련 법령(전자상거래법 등)에 따라 **5년**
> - 동의를 거부할 수 있으며, 거부하면 견적 안내와 접수가 어렵습니다.
>
> ☐ 위 내용을 확인했으며 개인정보 수집·이용에 동의합니다.

- 체크박스는 처음에 **비어 있어야** 합니다(미리 체크 금지).
- 마케팅 문자(할인·이벤트)를 보내려면 **별도의 선택 동의**가 따로 필요합니다. 이 문구로는 보낼 수 없습니다.

---

## 7. 홈페이지 서버 예시 코드 (Node.js / TypeScript)

```ts
// tonginClient.ts — 홈페이지 서버에서만 사용
const BASE = process.env.TONGIN_API_BASE ?? 'https://3-35-185-107.sslip.io/api';
const KEY = process.env.TONGIN_CHATBOT_KEY!;          // 비밀 열쇠(환경변수)
const DRY = process.env.TONGIN_DRY_RUN === 'true';    // 개발 중에는 true

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const waits = [0, 1000, 3000, 10000];
  let last: unknown;
  for (const w of waits) {
    if (w) await new Promise((r) => setTimeout(r, w));
    try {
      const res = await fetch(`${BASE}${path}`, {
        method,
        headers: {
          'X-Api-Key': KEY,
          'Content-Type': 'application/json',
          ...(DRY ? { 'X-Dry-Run': 'true' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return (await res.json()) as T;
      const err = await res.json().catch(() => ({}));
      if (res.status < 500) throw Object.assign(new Error(err.message ?? res.statusText), { status: res.status, final: true });
      last = new Error(`HTTP ${res.status}`);
    } catch (e) {
      if ((e as { final?: boolean }).final) throw e;
      last = e;
    }
  }
  throw last;
}

export type Role = 'CUSTOMER' | 'BOT' | 'AGENT';
export interface ChatMessage { id: string; role: Role; text: string; at?: string }
export interface Consent { agreed: boolean; agreedAt?: string; version?: string }

export const tongin = {
  ping: () => call<{ ok: boolean }>('GET', '/public/chatbot/ping'),
  saveSession: (
    sessionId: string,
    body: {
      messages?: ChatMessage[];
      phone?: string;
      customerName?: string;
      consent?: Consent;
      fields?: Record<string, unknown>;
      ended?: boolean;
    },
  ) =>
    call<{ sessionId: string; messageCount: number; hasContact: boolean; knownCustomer: boolean }>(
      'PUT',
      `/public/chatbot/sessions/${encodeURIComponent(sessionId)}`,
      body,
    ),
  intake: (body: {
    sessionId?: string;
    customerName: string;
    phone: string;
    consent: Consent;
    moveType?: 'HOME' | 'OFFICE';
    moveDate?: string;
    fromAddr?: string;
    fromAddrDetail?: string;
    toAddr?: string;
    toAddrDetail?: string;
    memo?: string;
  }) =>
    call<{ result: 'LEAD' | 'CALLBACK'; leadNo: string | null; duplicated: boolean }>(
      'POST',
      '/public/chatbot/intakes',
      body,
    ),
};

// 사용 예 — 챗봇이 한 번 답할 때마다(실패해도 대화는 계속)
// void tongin.saveSession(sid, { messages: [userMsg, botMsg], fields: extracted }).catch(log);
```

---

## 8. 완성 확인 목록

- [ ] 열쇠가 브라우저 코드나 네트워크 응답 어디에도 보이지 않는다
- [ ] `X-Dry-Run: true`로 아래 시험을 모두 통과했다
- [ ] 대화가 오갈 때마다 저장된다(같은 메시지를 두 번 보내도 한 번만)
- [ ] 연락처는 동의 체크 뒤에만 보낸다(체크박스는 처음에 비어 있음)
- [ ] 확인 카드에 받은 값이 미리 채워지고, 고칠 수 있다
- [ ] [접수하기]를 여러 번 눌러도 접수는 하나다
- [ ] `LEAD` / `CALLBACK` 결과에 맞는 안내를 보여 준다
- [ ] 통인 서버가 멈춰도 챗봇 대화는 계속된다
- [ ] 끝나면 `ended: true`를 보낸다
- [ ] 운영 전환 때 `X-Dry-Run`을 끄고, 통인 담당자와 실제 1건을 같이 확인한다

## 9. 시험 시나리오 (X-Dry-Run: true)

| # | 보낼 것 | 기대 결과 |
|---|---|---|
| 1 | 열쇠 없이 ping | 401 |
| 2 | 열쇠 넣고 ping | 200 `ok: true` |
| 3 | 메시지 2개 PUT | 200, `messageCount: 2` |
| 4 | `phone`만 PUT(동의 없음) | 400 |
| 5 | `phone` + `consent.agreed: true` PUT | 200, `hasContact: true` |
| 6 | 접수(날짜·출발지 있음) | 200, `result: "LEAD"` |
| 7 | 접수(날짜 없음) | 200, `result: "CALLBACK"` |
| 8 | 접수 `phone: "123"` | 400 |
| 9 | sessionId에 한글·공백 | 400 |

## 10. 문의

연동 중 궁금한 점, 열쇠 발급과 교체는 통인 CS Works 담당자에게 문의합니다. 열쇠는 문서나 메신저 단체방에 붙이지 않고 따로 전달받습니다.
