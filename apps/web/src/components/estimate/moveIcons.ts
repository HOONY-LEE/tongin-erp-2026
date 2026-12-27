import {
  AirVent,
  Amphora,
  Archive,
  Armchair,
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
  Lamp,
  Layers,
  Microwave,
  Monitor,
  Package,
  PanelsTopLeft,
  Piano,
  Refrigerator,
  Shirt,
  Sofa,
  Speaker,
  Sprout,
  Sun,
  ToyBrick,
  Tv,
  Utensils,
  WashingMachine,
  Wheat,
  Wind,
  Presentation,
  Printer,
  Vault,
  type LucideIcon,
} from 'lucide-react';
import {
  Bookcase,
  Chair,
  Desk,
  DisplayCabinet,
  HomeTheater,
  LowTable,
  SteamCloset,
  Vanity,
} from './furnitureIcons';

/** 방 종류(상품관리 › 방)마다 아이콘 */
const ROOM_LOOK: Record<string, LucideIcon> = {
  MASTER: BedDouble,
  BED1: BedSingle,
  BED2: BedSingle,
  BED3: BedSingle,
  BED4: BedSingle,
  LIVING: Sofa,
  KITCHEN: CookingPot,
  BATH: Bath,
  ENTRY: Footprints,
  UTILITY: WashingMachine,
  BALCONY_FRONT: Sun,
  BALCONY_BACK: Flower2,
};
/** 직접 이름을 적은 방·기타 */
export const roomLook = (code: string | null) => (code && ROOM_LOOK[code]) || Package;

/** 물품 이름에 든 말로 아이콘을 고른다 — 물품은 상품관리에서 더하고 고칠 수 있어서. 위에서부터 먼저 맞는 것 */
const ITEM_LOOK: [RegExp, LucideIcon][] = [
  [/이불|침구/, Layers],
  [/침대/, BedDouble],
  [/의류|옷/, Shirt],
  [/에어드레서|스타일러/, SteamCloset],
  [/장롱|옷장/, DoorClosed],
  [/책장/, Bookcase],
  [/책상/, Desk],
  [/^책/, Book],
  [/화장대/, Vanity],
  // '거실장식장'이 거실장으로 잡히지 않게 먼저
  [/장식장/, DisplayCabinet],
  [/거실장|콘솔/, PanelsTopLeft],
  [/장식품/, Gem],
  [/식탁/, Utensils],
  [/탁자|테이블/, LowTable],
  [/안마의자/, Armchair],
  [/의자/, Chair],
  [/소파/, Sofa],
  [/협탁/, Lamp],
  [/서랍|수납|고가구/, Archive],
  [/정수기냉장고|냉장고|냉동고/, Refrigerator],
  [/식기세척|식기건조/, WashingMachine],
  [/식기|그릇/, CookingPot],
  [/가스|인덕션|레인지$/, Flame],
  [/정수기/, GlassWater],
  [/쌀통/, Wheat],
  [/세탁기|건조기/, WashingMachine],
  [/공기청정/, Wind],
  [/에어컨/, AirVent],
  [/홈시어터/, HomeTheater],
  [/TV|티비/i, Tv],
  [/오디오|스피커/, Speaker],
  [/컴퓨터|모니터/, Monitor],
  [/피아노/, Piano],
  [/장난감/, ToyBrick],
  [/화분|식물/, Sprout],
  [/항아리|도자기/, Amphora],
  [/운동/, Dumbbell],
  [/자전거/, Bike],
  [/신발/, Footprints],
];
export const itemLook = (name: string): LucideIcon => {
  // 전자레인지는 '레인지'보다 먼저
  if (/전자레인지/.test(name)) return Microwave;
  return ITEM_LOOK.find(([re]) => re.test(name))?.[1] ?? Package;
};

/** 기업이전 물품 — '소형'처럼 이름만으로 모르는 것은 분류(금고·냉장고…)로 고른다 */
const CORP_LOOK: [RegExp, LucideIcon][] = [
  [/금고/, Vault],
  [/복합기|세단기|프린터/, Printer],
  [/칠판|보드/, Presentation],
  [/모니터|PC/, Monitor],
  [/파티션/, PanelsTopLeft],
  [/공용장|캐비닛|랙/, Archive],
];
export const corpItemLook = (category: string, name: string): LucideIcon => {
  const of = (x: string) => {
    const own = CORP_LOOK.find(([re]) => re.test(x))?.[1] ?? itemLook(x);
    return own === Package ? undefined : own;
  };
  return of(name) ?? (/박스/.test(category) ? Package : of(category)) ?? Package;
};
