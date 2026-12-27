import {
  AirVent,
  Amphora,
  Archive,
  Bath,
  BedDouble,
  BedSingle,
  Bike,
  Book,
  CookingPot,
  DoorClosed,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  Gem,
  GlassWater,
  LampDesk,
  Layers,
  Library,
  Microwave,
  Monitor,
  Package,
  PanelsTopLeft,
  Piano,
  Refrigerator,
  RockingChair,
  Shirt,
  Sofa,
  Sparkles,
  Speaker,
  Sprout,
  Sun,
  Table2,
  ToyBrick,
  Trophy,
  Tv,
  Utensils,
  WashingMachine,
  Wheat,
  Wind,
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

const BED = '#7c5cd6';
const LIVING = '#d9822b';
const KITCHEN = '#d64545';
const ELEC = '#3b7ddd';
const WATER = '#1f9bb3';
const ETC = '#3f9a5a';
const WOOD = '#8a6a4a';
/** 물품 이름에 든 말로 아이콘을 고른다 — 물품은 상품관리에서 더하고 고칠 수 있어서. 위에서부터 먼저 맞는 것 */
const ITEM_LOOK: [RegExp, LucideIcon, string][] = [
  [/이불|침구/, Layers, BED],
  [/침대/, BedDouble, BED],
  [/의류|옷/, Shirt, BED],
  [/에어드레서|스타일러/, Shirt, ELEC],
  [/장롱|옷장/, DoorClosed, WOOD],
  [/책장/, Library, WOOD],
  [/책상/, LampDesk, WOOD],
  [/^책/, Book, WOOD],
  [/화장대/, Sparkles, BED],
  [/거실장|콘솔/, PanelsTopLeft, WOOD],
  [/장식장/, Trophy, WOOD],
  [/장식품/, Gem, LIVING],
  [/식탁/, Utensils, KITCHEN],
  [/탁자|테이블/, Table2, WOOD],
  [/의자/, RockingChair, WOOD],
  [/소파/, Sofa, LIVING],
  [/협탁|서랍|수납|고가구/, Archive, WOOD],
  [/정수기냉장고|냉장고|냉동고/, Refrigerator, ELEC],
  [/식기세척|식기건조/, WashingMachine, ELEC],
  [/식기|그릇/, CookingPot, KITCHEN],
  [/가스|인덕션|레인지$/, Flame, KITCHEN],
  [/정수기/, GlassWater, WATER],
  [/쌀통/, Wheat, KITCHEN],
  [/세탁기|건조기/, WashingMachine, ELEC],
  [/공기청정/, Wind, WATER],
  [/에어컨/, AirVent, WATER],
  [/홈시어터|TV|티비/i, Tv, ELEC],
  [/오디오|스피커/, Speaker, ELEC],
  [/컴퓨터|모니터/, Monitor, ELEC],
  [/피아노/, Piano, BED],
  [/장난감/, ToyBrick, LIVING],
  [/화분|식물/, Sprout, ETC],
  [/항아리|도자기/, Amphora, WOOD],
  [/운동/, Dumbbell, ETC],
  [/자전거/, Bike, ETC],
  [/신발/, Footprints, WOOD],
];
const PLAIN = { icon: Package, color: '#6b7280' };
export const itemLook = (name: string) => {
  // 전자레인지는 '레인지'보다 먼저
  if (/전자레인지/.test(name)) return { icon: Microwave, color: KITCHEN };
  const hit = ITEM_LOOK.find(([re]) => re.test(name));
  return hit ? { icon: hit[1], color: hit[2] } : PLAIN;
};
