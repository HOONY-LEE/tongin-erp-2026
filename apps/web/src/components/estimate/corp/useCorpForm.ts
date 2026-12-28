import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plain, useDraft } from '../draft';
import type { CorpData } from './types';

/**
 * 기업이전 탭 하나의 입력 상태 — 가정이사 useTabForm과 같은 규칙.
 * 서버 값이 새로 와도(다른 탭 저장) 이 탭에 저장 안 한 변경이 있으면 덮어쓰지 않는다.
 * 비교는 화면에만 쓰는 uid를 빼고 한다.
 */
export function useCorpForm<T>(
  data: CorpData,
  derive: (d: CorpData) => T,
  onDirtyChange: (dirty: boolean) => void,
  step: string,
  signed = false,
) {
  const deriveRef = useRef(derive);
  deriveRef.current = derive;
  const base = useMemo(() => deriveRef.current(data), [data]);
  const [form, setForm] = useState<T>(base);
  const dirty = useMemo(() => plain(form) !== plain(base), [form, base]);

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (!dirtyRef.current) setForm(base);
  }, [base]);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useDraft(step, signed, { base, form, dirty, setForm });

  const reset = useCallback(() => setForm(base), [base]);
  // 저장을 시작한 뒤 더 고친 내용이 있으면 덮지 않는다(그대로 '저장 안 됨'으로 남는다)
  const formRef = useRef(form);
  formRef.current = form;
  const accept = (next: CorpData, derived?: T) => {
    if (formRef.current !== form) return;
    dirtyRef.current = false;
    setForm(derived ?? deriveRef.current(next));
  };
  return { form, setForm, dirty, reset, accept };
}
