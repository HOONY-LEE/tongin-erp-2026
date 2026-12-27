import { useSyncExternalStore } from 'react';
import type { VolumeUnit } from '@tongin/shared';

/**
 * 견적 단위(CBM·톤) — 프로필 › 설정에서 고르고 이 기기에 기억한다(테마·글자 크기와 같게).
 * 아직 물품을 적지 않은 견적에만 쓰인다. 물품을 적어 저장한 견적은 그 견적의 단위를 지킨다.
 */
const KEY = 'field.volumeUnit';
const subs = new Set<() => void>();
const read = (): VolumeUnit => (localStorage.getItem(KEY) === 'TON' ? 'TON' : 'CBM');

export function setUnitPref(v: VolumeUnit) {
  localStorage.setItem(KEY, v);
  subs.forEach((f) => f());
}
export const useUnitPref = () =>
  useSyncExternalStore((f) => {
    subs.add(f);
    return () => subs.delete(f);
  }, read);
