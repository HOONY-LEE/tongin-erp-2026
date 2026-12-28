import { useRef } from 'react';

const FLASH_MS = 1800;

/**
 * 방금 넣은 방·물품에 초록 테두리를 잠깐 둘렀다 지운다.
 * 저장하면 번호표(uid)가 바뀌어 줄이 새로 그려지므로, 시작한 때를 기억했다가 이어서 보여 준다(두 번 반짝이지 않게).
 */
export function useFlash() {
  /** 번호표 → 테두리를 두르기 시작한 때 */
  const started = useRef(new Map<string, number>());
  /** 창에 가려져 있어 아직 보여 주지 않은 것 — 창을 닫을 때 한꺼번에 */
  const waiting = useRef(new Set<string>());
  const shown = useRef(new WeakSet<Element>());

  const flash = (uid: string) => started.current.set(uid, performance.now());

  return {
    flash,
    /** 창이 닫히면 보여 줄 것으로 적어 둔다 */
    hold: (uid: string) => waiting.current.add(uid),
    release: () => {
      waiting.current.forEach(flash);
      waiting.current.clear();
    },
    /** 저장으로 번호표가 바뀌면 새 번호표로 이어 준다 */
    follow: (from: string, to: string) => {
      const at = started.current.get(from);
      if (at !== undefined) started.current.set(to, at);
      if (waiting.current.has(from)) waiting.current.add(to);
    },
    /** 그 줄의 ref에서 부른다 */
    paint: (uid: string, el: HTMLElement | null) => {
      const at = started.current.get(uid);
      if (!el || at === undefined) return;
      const passed = performance.now() - at;
      if (passed >= FLASH_MS) {
        started.current.delete(uid);
        return;
      }
      if (shown.current.has(el)) return;
      shown.current.add(el);
      // 안쪽으로 두른다 — 줄을 감싼 카드가 넘치는 부분을 자르기 때문
      const ring = (color: string) => ({
        outline: `2px solid ${color}`,
        outlineOffset: '-2px',
        borderRadius: '10px',
      });
      const run = el.animate(
        [ring('#16a34a'), { ...ring('#16a34a'), offset: 0.6 }, ring('rgb(22 163 74 / 0)')],
        { duration: FLASH_MS, easing: 'ease-out' },
      );
      run.currentTime = passed;
    },
  };
}
