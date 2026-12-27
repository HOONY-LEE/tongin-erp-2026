import { createLucideIcon } from 'lucide-react';

/** lucide에 알맞은 그림이 없는 가구·가전 — 같은 24칸·같은 선 굵기로 그린다 */

/** 책장 — 칸마다 책이 꽂힌 장 */
export const Bookcase = createLucideIcon('bookcase', [
  ['rect', { x: '4', y: '2', width: '16', height: '20', rx: '2', key: 'frame' }],
  ['path', { d: 'M4 9h16M4 15.5h16', key: 'shelves' }],
  ['path', { d: 'M8 5v4M11 5v4M14.5 5.2 16 9M8.5 12l-1 3.5M13 11.5v4M16 11.5v4', key: 'books' }],
]);

/** 장식장 — 유리문 두 짝과 아래 서랍 */
export const DisplayCabinet = createLucideIcon('display-cabinet', [
  ['rect', { x: '4', y: '2', width: '16', height: '18', rx: '2', key: 'frame' }],
  ['path', { d: 'M12 2v13M4 15h16M11 17.5h2', key: 'doors' }],
  ['path', { d: 'm6.8 8 2.4-2.6M14.8 8l2.4-2.6', key: 'glass' }],
  ['path', { d: 'M7 20v2M17 20v2', key: 'feet' }],
]);

/** 화장대 — 둥근 거울이 달린 서랍 탁자 */
export const Vanity = createLucideIcon('vanity', [
  ['circle', { cx: '12', cy: '6.5', r: '4.5', key: 'mirror' }],
  ['path', { d: 'M10 6.5a2 2 0 0 1 2-2', key: 'shine' }],
  ['path', { d: 'M12 11v3M3 14h18M5 14v8M19 14v8M5 18.5h14M11 16.2h2', key: 'table' }],
]);

/** 의자 — 등받이·앉는 판·다리 */
export const Chair = createLucideIcon('chair', [
  ['rect', { x: '7', y: '2', width: '10', height: '8', rx: '2', key: 'back' }],
  ['path', { d: 'M9 10v3.5M15 10v3.5', key: 'posts' }],
  ['rect', { x: '5', y: '13.5', width: '14', height: '3', rx: '1.5', key: 'seat' }],
  ['path', { d: 'M7 16.5V22M17 16.5V22', key: 'legs' }],
]);

/** 책상 — 한쪽에 서랍이 달린 책상 */
export const Desk = createLucideIcon('desk', [
  ['path', { d: 'M2 6h20M4 6v14M20 6v14', key: 'top' }],
  ['path', { d: 'M12 6v9h8M12 10.5h8M15.5 8.2h1M15.5 12.7h1', key: 'drawers' }],
]);

/** 탁자 — 판과 네 다리 */
export const LowTable = createLucideIcon('low-table', [
  ['rect', { x: '2', y: '7', width: '20', height: '3', rx: '1', key: 'top' }],
  ['path', { d: 'M4.5 10v9M19.5 10v9M8 10v5M16 10v5', key: 'legs' }],
]);

/** 에어드레서·스타일러 — 옷걸이가 걸린 장과 아래쪽 스팀 */
export const SteamCloset = createLucideIcon('steam-closet', [
  ['rect', { x: '4.5', y: '2', width: '15', height: '20', rx: '2', key: 'frame' }],
  ['path', { d: 'M10.6 6.4A1.4 1.4 0 1 1 12 7.8v.9l4 3.1H8l4-3.1', key: 'hanger' }],
  [
    'path',
    {
      d: 'M9 15.2c-.9 1.2.9 2.2 0 3.4M12 15.2c-.9 1.2.9 2.2 0 3.4M15 15.2c-.9 1.2.9 2.2 0 3.4',
      key: 'steam',
    },
  ],
]);

/** 홈시어터 — 화면 양옆의 스피커와 사운드바 */
export const HomeTheater = createLucideIcon('home-theater', [
  ['rect', { x: '7.5', y: '4', width: '9', height: '8', rx: '1', key: 'screen' }],
  ['rect', { x: '1.5', y: '6', width: '3.5', height: '14', rx: '1', key: 'left' }],
  ['rect', { x: '19', y: '6', width: '3.5', height: '14', rx: '1', key: 'right' }],
  [
    'path',
    { d: 'M3.25 9.5h.01M3.25 15.5h.01M20.75 9.5h.01M20.75 15.5h.01M8.5 17h7', key: 'sound' },
  ],
]);
