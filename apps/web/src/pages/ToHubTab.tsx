import { Navigate, useLocation } from 'react-router-dom';

/** 예전 메뉴 주소 → 합쳐진 메뉴의 그 탭으로(뒤에 붙은 ?detail= 같은 건 그대로) */
export function ToHubTab({ path, param, value }: { path: string; param: string; value: string }) {
  const { search } = useLocation();
  const p = new URLSearchParams(search);
  p.set(param, value);
  return <Navigate to={`${path}?${p.toString()}`} replace />;
}
