import { useMemo } from 'react';
import { useMenuLabel } from '../lib/menu';
import { PageHubContext } from '../lib/pageHub';
import Crm from './Crm';

/** 기업이전 — 기업 영업(업체별 상담·견적·수주)만. 제휴사·전속사는 '제휴·전속' 메뉴에서 */
export default function B2bMove() {
  const menuLabel = useMenuLabel();
  const hub = useMemo(() => ({ title: menuLabel('partner-mgmt'), tabs: null }), [menuLabel]);
  return (
    <PageHubContext.Provider value={hub}>
      <Crm key="B2B" pipeline="B2B" />
    </PageHubContext.Provider>
  );
}
