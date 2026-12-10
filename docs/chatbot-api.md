# 홈페이지 챗봇 → 통인 CS Works 연동 사용 설명서

홈페이지 챗봇의 **대화 내역**과 **접수**를 CS Works로 보내는 방법입니다.
보낸 대화는 CS Works의 **[챗봇 상담]** 메뉴에서 보이고, 그 번호로 전화가 오면 **상담 콘솔 이력**에 바로 뜹니다.

- 명세 화면(Swagger): `https://3-35-185-107.sslip.io/api/public/chatbot/docs`
- 명세 파일(OpenAPI JSON): `https://3-35-185-107.sslip.io/api/public/chatbot/openapi.json`

---

## 1. 먼저 알아 둘 것

| 항목 | 내용 |
|---|---|
| 주소 | `https://3-35-185-107.sslip.io/api` (운영) |
| 인증 | 머리말 `X-Api-Key: <비밀 열쇠>` — 열쇠는 따로 전달합니다 |
| 형식 | `Content-Type: application/json`, 글자는 UTF-8 |
| 시각 | ISO 8601 (`2026-12-10T09:30:00+09:00`). 시간대를 꼭 붙여 주세요 |
| 요청 제한 | IP당 1분에 300번(접수는 30번). 넘으면 400 |

### 꼭 지켜 주세요
1. **홈페이지 서버에서만 부르기.** 비밀 열쇠가 브라우저 코드(JS)에 들어가면 누구나 볼 수 있어 가짜 접수가 들어옵니다. 브라우저 → 홈페이지 서버 → CS Works 순서로 보내 주세요.
2. **연락처를 보낼 때는 개인정보 수집·이용 동의**를 같이 보내 주세요(`consent.agreed = true`). 없으면 400으로 거절합니다.
3. 열쇠는 코드 저장소에 올리지 말고 서버 환경변수로 두세요.

---

## 2. 열쇠 확인 — `GET /public/chatbot/ping`

```bash
curl -H "X-Api-Key: $KEY" https://3-35-185-107.sslip.io/api/public/chatbot/ping
# {"ok":true,"time":"2026-12-10T00:30:00.000Z"}
```

---

## 3. 대화 저장 — `PUT /public/chatbot/sessions/{sessionId}`

대화가 오갈 때마다(또는 몇 개씩 모아서) **같은 `sessionId`로** 보내 주세요.

- 처음이면 새로 만들고, 있으면 **새 메시지만 이어 붙입니다.**
- 같은 메시지 `id`를 다시 보내도 한 번만 저장되니, 실패하면 그대로 다시 보내면 됩니다.
- 이렇게 하면 고객이 중간에 나가도 거기까지는 남습니다.

`sessionId`: 홈페이지가 정하는 대화 번호(영문·숫자·`_ . : -`, 80자까지). 예: `chat-20261210-a1b2c3`

### 보내는 값 (모두 선택)

| 필드 | 형식 | 설명 |
|---|---|---|
| `messages` | 배열(한 번에 200개까지) | 새로 오간 메시지 |
| `messages[].id` | 문자 | 메시지 고유 번호(대화 안에서 겹치지 않게) |
| `messages[].role` | `CUSTOMER` / `BOT` / `AGENT` | 고객 / 챗봇 / 상담원 |
| `messages[].text` | 문자(4000자까지) | 내용 |
| `messages[].at` | 시각 | 보낸 시각(없으면 받은 시각) |
| `phone` | 문자 | 연락처. 하이픈 있어도 됨. **보내면 `consent` 필요** |
| `customerName` | 문자 | 고객 이름 |
| `consent` | 객체 | `{ "agreed": true, "agreedAt": "...", "version": "v1" }` — `version`은 동의 문구 판(문구가 바뀌면 올려 주세요) |
| `fields` | 객체 | 챗봇이 대화에서 뽑은 값. 보낼 때마다 **합쳐집니다**(빈 값은 무시) |
| `ended` | 참/거짓 | 대화가 끝났으면 `true` |

`fields` 권장 키:

| 키 | 예 | 뜻 |
|---|---|---|
| `moveType` | `HOME` / `OFFICE` | 가정 이사 / 기업 이사 |
| `moveDate` | `2027-01-15` | 이사 날짜 |
| `fromAddr` | `서울특별시 강남구 테헤란로 1` | 출발지 |
| `toAddr` | `경기도 성남시 분당구 판교역로 2` | 도착지 |
| `rooms` | `3` | 방 개수 |
| `note` | `피아노 있음` | 기타 |

그 밖의 키도 넣을 수 있습니다(화면에 키 이름 그대로 보임).

### 예 1 — 대화 중간

```bash
curl -X PUT https://3-35-185-107.sslip.io/api/public/chatbot/sessions/chat-20261210-a1b2c3 \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{
    "messages": [
      { "id": "m1", "role": "BOT", "text": "안녕하세요, 통인익스프레스입니다. 무엇을 도와드릴까요?", "at": "2026-12-10T09:30:00+09:00" },
      { "id": "m2", "role": "CUSTOMER", "text": "다음 달 15일에 강남에서 분당으로 이사해요", "at": "2026-12-10T09:30:20+09:00" }
    ],
    "fields": { "moveType": "HOME", "moveDate": "2027-01-15", "fromAddr": "서울특별시 강남구" }
  }'
```

### 예 2 — 연락처를 받았을 때

```bash
curl -X PUT https://3-35-185-107.sslip.io/api/public/chatbot/sessions/chat-20261210-a1b2c3 \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{
    "phone": "010-1234-5678",
    "customerName": "홍길동",
    "consent": { "agreed": true, "agreedAt": "2026-12-10T09:32:00+09:00", "version": "v1" },
    "messages": [
      { "id": "m3", "role": "BOT", "text": "정확한 견적을 위해 연락처를 남겨 주세요." },
      { "id": "m4", "role": "CUSTOMER", "text": "010-1234-5678 홍길동입니다" }
    ]
  }'
```

### 받는 값

```json
{ "sessionId": "chat-20261210-a1b2c3", "messageCount": 4, "hasContact": true, "knownCustomer": false }
```

- `hasContact`: 연락처를 받았는지
- `knownCustomer`: 예전에 이용한 고객 번호인지(챗봇 말투를 바꾸는 데 쓸 수 있어요)

---

## 4. 접수 — `POST /public/chatbot/intakes`

고객이 상담 신청을 마치면 보내 주세요.

- **이사 날짜(`moveDate`)와 출발지(`fromAddr`)가 있으면** → CS Works에 **접수**가 만들어집니다(접수 경로: 홈페이지 챗봇).
- **둘 중 하나라도 없으면** → 상담원 **콜백 목록**에 "챗봇" 표시로 올라가고, 상담원이 다시 전화합니다.
- 같은 `sessionId`로 두 번 보내면 새로 만들지 않고 **처음 결과를 돌려줍니다**(`duplicated: true`).
- `sessionId`를 주면 대화 내용이 접수 메모에 붙고, 접수와 대화가 이어집니다.

### 보내는 값

| 필드 | 필수 | 설명 |
|---|---|---|
| `customerName` | ✔ | 고객 이름 |
| `phone` | ✔ | 연락처 |
| `consent` | ✔ | `{ "agreed": true, ... }` |
| `sessionId` | | 이 접수가 나온 대화 |
| `moveType` | | `HOME` / `OFFICE` |
| `moveDate` | | `YYYY-MM-DD` |
| `fromAddr` / `fromAddrDetail` | | 출발지 도로명 주소(시·도부터) / 상세 |
| `toAddr` / `toAddrDetail` | | 도착지 |
| `memo` | | 고객 요청 사항(1000자까지) |

> 주소는 `서울특별시 강남구 …`처럼 **시·도부터** 보내 주세요. 그래야 가까운 지점·담당 플래너를 자동으로 추천합니다.
> 도로명 주소 검색(카카오·행안부)을 챗봇 안에 띄우면 가장 정확합니다.

```bash
curl -X POST https://3-35-185-107.sslip.io/api/public/chatbot/intakes \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{
    "sessionId": "chat-20261210-a1b2c3",
    "customerName": "홍길동",
    "phone": "010-1234-5678",
    "consent": { "agreed": true, "version": "v1" },
    "moveType": "HOME",
    "moveDate": "2027-01-15",
    "fromAddr": "서울특별시 강남구 테헤란로 1",
    "fromAddrDetail": "101동 1001호",
    "toAddr": "경기도 성남시 분당구 판교역로 2",
    "memo": "피아노 있음"
  }'
```

### 받는 값

```json
{ "result": "LEAD", "leadNo": "RC2612100001", "duplicated": false }
```

| `result` | 뜻 | 고객에게 보여 줄 말(예) |
|---|---|---|
| `LEAD` | 접수 완료 | "접수되었습니다(접수번호 RC…). 담당자가 곧 연락드려요." |
| `CALLBACK` | 정보가 모자라 상담원이 전화 | "상담원이 곧 전화드려 자세히 안내해 드릴게요." |

---

## 5. 오류

| 코드 | 언제 | 할 일 |
|---|---|---|
| 400 | 값이 잘못됨(동의 없이 연락처, 번호 자리수, 형식 등) | `message`를 보고 고쳐서 다시 |
| 401 | 열쇠가 틀림·없음 | 열쇠 확인 |
| 5xx / 시간 초과 | 우리 서버 문제 | **같은 내용 그대로** 잠시 뒤 다시(같은 id라 두 번 저장되지 않음) |

오류 모양: `{ "statusCode": 400, "message": "연락처는 숫자 9~11자리로 보내 주세요." }`

---

## 6. 추천 흐름

```
고객이 챗봇 열기
  └ 대화가 오갈 때마다 PUT sessions/{id}  (messages + 뽑은 fields)
고객이 가격·날짜를 물음  ← 여기서 연락처 요청("정확한 견적을 위해…")
  └ 동의 + 연락처 받으면 PUT sessions/{id}  (phone, consent)
필수 항목(날짜·출발지) 중 빈 것만 되묻기 (달력·주소 검색 칸을 대화 안에 띄우면 좋음)
고객이 신청
  └ POST intakes  → LEAD 또는 CALLBACK
대화 끝
  └ PUT sessions/{id}  { "ended": true }
```

### 개인정보
- 연락처 없이 끝난 대화는 **90일 뒤 자동으로 지웁니다.**
- 연락처를 받은 대화는 고객 상담 이력으로 보관합니다.
