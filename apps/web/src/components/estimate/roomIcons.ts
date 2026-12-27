import {
  Bath,
  BedDouble,
  BedSingle,
  CookingPot,
  Flower2,
  Footprints,
  Package,
  Sofa,
  Sun,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react';

/** 방 종류(상품관리 › 방)마다 아이콘과 옅은 색 — 목록에서 한눈에 구분되게 */
const ROOM_LOOK: Record<string, { icon: LucideIcon; color: string }> = {
  MASTER: { icon: BedDouble, color: '#7c5cd6' },
  BED1: { icon: BedSingle, color: '#3b7ddd' },
  BED2: { icon: BedSingle, color: '#3b7ddd' },
  BED3: { icon: BedSingle, color: '#3b7ddd' },
  BED4: { icon: BedSingle, color: '#3b7ddd' },
  LIVING: { icon: Sofa, color: '#d9822b' },
  KITCHEN: { icon: CookingPot, color: '#d64545' },
  BATH: { icon: Bath, color: '#1f9bb3' },
  ENTRY: { icon: Footprints, color: '#8a6a4a' },
  UTILITY: { icon: WashingMachine, color: '#5b7083' },
  BALCONY_FRONT: { icon: Sun, color: '#c79a10' },
  BALCONY_BACK: { icon: Flower2, color: '#3f9a5a' },
};
/** 직접 이름을 적은 방·기타 */
export const roomLook = (code: string | null) =>
  (code && ROOM_LOOK[code]) || { icon: Package, color: '#6b7280' };
