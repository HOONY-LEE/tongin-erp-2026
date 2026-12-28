import { MOVING_TERMS } from './contractTerms';

/** 이사화물 표준약관 본문 — 서명 화면의 약관 상자와 고객이 문자로 여는 약관 페이지가 같이 쓴다 */
export function MovingTerms() {
  return (
    <>
      {MOVING_TERMS.map((x, i) =>
        x.kind === 'chapter' ? (
          <h3 key={i}>{x.text}</h3>
        ) : x.kind === 'article' ? (
          <h4 key={i}>{x.text}</h4>
        ) : (
          <p key={i} data-sub={x.kind === 'sub' || undefined}>
            {x.text}
          </p>
        ),
      )}
    </>
  );
}
