/**
 * 내려받는 파일에서 고객명·전화번호 가리기 — 칸뿐 아니라 문자 내용 속 이름·번호도 가린다.
 * (지점에 보낸 문자에는 '○○○고객님 / 연락처 : 010-…'이 그대로 들어 있다)
 */

/** 홍길동 → 홍*동, 김민 → 김* */
export function maskPersonName(s: string): string {
  const c = [...s.trim()];
  if (!c.length) return '';
  if (c.length === 1) return '*';
  if (c.length === 2) return `${c[0]}*`;
  return `${c[0]}${'*'.repeat(c.length - 2)}${c[c.length - 1]}`;
}

/** 휴대폰·일반전화·안심번호(050x). 대표번호(1899-…)는 고객 번호가 아니라 그대로 둔다 */
const maskDigits = (d: string) => `${d.slice(0, d.startsWith('02') ? 2 : 3)}-****-${d.slice(-4)}`;
// 뒤돌아보기(?<!)는 옛 아이폰(16.3 이하)에서 앱 전체를 멈추게 해 쓰지 않는다 — 앞 글자를 함께 잡는다
const PHONE_RE =
  /(^|\D)((?:\+?82[-.\s]?\(?0?\)?1[016789]|01[016789]|050\d|02|0[3-6]\d|070)[-.\s)]{0,2}\d{3,4}[-.\s]{0,2}\d{4})(?!\d)/g;
export const maskPhones = (s: string) =>
  s.replace(PHONE_RE, (_all, pre: string, m: string) => {
    const d = m.replace(/\D/g, '').replace(/^820?1/, '01');
    return pre + maskDigits(d);
  });

/** 번호만 든 칸 — 모양이 낯설어도(짧은 번호·해외 번호) 뒤 네 자리만 남긴다 */
export function maskPhoneCell(s: string): string {
  const d = s.replace(/\D/g, '');
  if (!d) return s ? '****' : '';
  if (d.length < 7) return '*'.repeat(d.length);
  return maskDigits(d);
}

/** '님' 앞에 와도 이름이 아닌 말 */
const NOT_NAME = new Set(
  '고객 부모 사장 지점장 소장 팀장 실장 과장 대리 부장 이사 대표 담당자 기사 통인 통인익스프레스 소중한 모든 기존 신규 저희'.split(
    ' ',
  ),
);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 문자 제목·내용 속 고객명·전화번호·고객마다 다른 링크를 가린다. names = 이 문자의 고객명(알면) */
export function maskMessage(text: string, names: (string | null | undefined)[] = []): string {
  let out = text.replace(/(https?:\/\/[^\s/]+)\/[^\s]+/gi, '$1/***');
  for (const n of names) {
    const name = n?.trim();
    if (name && [...name].length >= 2)
      out = out.replace(new RegExp(escape(name), 'g'), maskPersonName(name));
  }
  // '○○○고객님', '○○○ 님'
  out = out.replace(
    /(^|[\s\][:：(,/·"'>])([^\s\][:：,/·"'>]{1,20}?)(\s*)(고객님|님)/gm,
    (all, pre: string, who: string, gap: string, tail: string) =>
      NOT_NAME.has(who) || who.includes('*')
        ? all
        : // '홍길동(남편)' — 괄호 앞 이름만
          `${pre}${who.replace(/^[^(]+/, maskPersonName)}${gap}${tail}`,
  );
  // '성함 : ○○○', '고객명: ○○○'
  out = out.replace(
    /(고객명|성함|이름|성명|예약자|신청자)(\s*[:：]\s*)([^\s,/(]{2,20})/g,
    (all, label: string, gap: string, who: string) =>
      who.includes('*') ? all : `${label}${gap}${maskPersonName(who)}`,
  );
  return maskPhones(out);
}
