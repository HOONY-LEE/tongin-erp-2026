import { createContext, useContext, type ReactNode } from 'react';

/**
 * 여러 화면을 탭으로 묶은 메뉴(예: 가맹점 관리) — 안에 든 화면은 자기 머리글 제목 대신 묶음 제목을 쓰고,
 * 머리글 아래에 묶음 탭을 단다. 묶음 밖(혼자 열린 화면)에서는 null.
 */
export interface PageHub {
  title: string;
  tabs: ReactNode;
  /** 머리글 오른쪽 버튼 */
  actions?: ReactNode;
}

export const PageHubContext = createContext<PageHub | null>(null);
export const usePageHub = () => useContext(PageHubContext);
