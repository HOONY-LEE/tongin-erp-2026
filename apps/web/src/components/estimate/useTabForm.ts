import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDraft } from './draft';
import type { EstimateDetailData } from './types';

/**
 * 탭 하나의 입력 상태.
 * - 서버 데이터에서 폼 값을 만들고, 달라졌는지(dirty)를 비교로 판정한다.
 * - 서버 데이터가 새로 오면(다른 탭 저장 등) "이 탭에 저장 안 한 변경이 없을 때만" 다시 맞춘다 —
 *   그렇지 않으면 옵션 탭을 저장하는 순간 물품 탭에 입력하던 내용이 날아간다.
 */
export function useTabForm<T>(
  data: EstimateDetailData,
  derive: (d: EstimateDetailData) => T,
  onDirtyChange: (dirty: boolean) => void,
  /** 단계 이름 — 저장 못 한 입력을 이 기기에 보관할 때 쓴다 */
  step: string,
  signed = false,
) {
  // derive는 렌더마다 새 함수일 수 있어 ref로 고정한다
  const deriveRef = useRef(derive);
  deriveRef.current = derive;

  const base = useMemo(() => deriveRef.current(data), [data]);
  const [form, setForm] = useState<T>(base);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(base), [form, base]);

  // 새 서버 값이 오면 — 바로 전 서버 값과 같던(고치지 않은) 화면만 새 값으로. 새 값과 견주면 늘 '고친 것'으로 보인다
  const baseRef = useRef(base);
  useEffect(() => {
    const before = JSON.stringify(baseRef.current);
    baseRef.current = base;
    setForm((f) => (JSON.stringify(f) === before ? base : f));
  }, [base]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useDraft(step, signed, { base, form, dirty, setForm });

  const reset = useCallback(() => setForm(base), [base]);
  /** 저장 직후 — 서버가 돌려준 값이 곧 새 기준이므로 폼도 그 값으로 맞춘다 */
  // 저장을 시작한 뒤 더 고친 내용이 있으면 덮지 않는다(그대로 '저장 안 됨'으로 남는다)
  const formRef = useRef(form);
  formRef.current = form;
  const accept = (next: EstimateDetailData) => {
    if (formRef.current !== form) return;
    setForm(deriveRef.current(next));
  };

  return { form, setForm, dirty, reset, accept };
}
