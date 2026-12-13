import { CS_SETTING_DEFAULT, type CsSettingData } from '@tongin/shared';

/**
 * 지금 쓰는 상담 설정 — 전화가 올 때마다 DB를 읽지 않게 메모리에 둔다(서버 한 대).
 * CsSettingService가 켤 때·저장할 때 바꾼다. 읽기 전이면 기본값.
 */
let current: CsSettingData = { ...CS_SETTING_DEFAULT };
export const csSetting = () => current;
export const setCsSetting = (s: CsSettingData) => {
  current = s;
};
