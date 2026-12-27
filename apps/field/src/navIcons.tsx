import { useId, type ReactNode } from 'react';

/**
 * 폰 아래 메뉴바 — 고른 메뉴에 쓰는 채운 아이콘(고르지 않은 것은 lucide 선 아이콘).
 * 메뉴바가 반투명이라 안쪽 무늬는 색을 칠하지 않고 뚫는다(mask).
 */
type NavIcon = (p: { size?: number }) => JSX.Element;

function filled(body: ReactNode, cut: ReactNode, top?: ReactNode): NavIcon {
  return function FilledIcon({ size = 24 }) {
    const id = `nav${useId().replace(/:/g, '')}`;
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <g fill="#fff" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {body}
          </g>
          <g fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round">
            {cut}
          </g>
          {top && <g fill="#fff">{top}</g>}
        </mask>
        <rect width="24" height="24" fill="currentColor" mask={`url(#${id})`} />
      </svg>
    );
  };
}

const board = (
  <>
    <rect x="8" y="2" width="8" height="4" rx="1" />
    <rect x="4" y="4" width="16" height="18" rx="2" />
  </>
);
const clip = <path d="M8.5 7.6h7" strokeWidth="1.4" />;

export const HomeFilled = filled(
  <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  <path d="M9.5 23v-7.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V23z" fill="#000" strokeWidth="1" />,
);
export const LeadsFilled = filled(
  board,
  <>
    {clip}
    <path d="M12 12h4M12 17h4M8 12h.01M8 17h.01" />
  </>,
);
export const IntakeFilled = filled(
  board,
  <>
    {clip}
    <path d="M8.5 14.5h7M12 18v-7" />
  </>,
);
export const CalendarFilled = filled(
  <>
    <path d="M8 2v4M16 2v4" />
    <rect x="3" y="4" width="18" height="18" rx="2" />
  </>,
  <>
    <path d="M1 9.6h22" strokeWidth="1.6" />
    <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" strokeWidth="2.2" />
  </>,
);
export const CorpFilled = filled(
  <>
    <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
    <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
    <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
  </>,
  <>
    <path d="M5 11v12M19 8v15" strokeWidth="1.3" strokeLinecap="butt" />
    <path d="M10 6.5h4M10 11h4M10 15.5h4" />
  </>,
);
export const WorksFilled = filled(
  <>
    <path d="M4 4h8a2 2 0 0 1 2 2v12H3a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2z" />
    <path d="M14 8h3.52a1 1 0 0 1 .78.376l3.48 4.35A1 1 0 0 1 22 13.35V17a1 1 0 0 1-1 1h-7z" />
  </>,
  <>
    <path d="M14.6 7v9" strokeWidth="1.3" strokeLinecap="butt" />
    <circle cx="7" cy="18.4" r="3" fill="#000" strokeWidth="1" />
    <circle cx="17" cy="18.4" r="3" fill="#000" strokeWidth="1" />
  </>,
  <>
    <circle cx="7" cy="18.4" r="2.3" />
    <circle cx="17" cy="18.4" r="2.3" />
  </>,
);
