import { Navigate, useLocation } from 'react-router-dom';

export type FranchiseSection = 'list' | 'contract' | 'cases' | 'orders' | 'recruit';

/** 예전 주소(/franchise 등) → 가맹점 관리의 그 탭으로(뒤에 붙은 ?detail= 같은 건 그대로) */
export function ToFranchiseSection({ section }: { section: FranchiseSection }) {
  const { search } = useLocation();
  const p = new URLSearchParams(search);
  p.set('section', section);
  return <Navigate to={`/branches?${p.toString()}`} replace />;
}
