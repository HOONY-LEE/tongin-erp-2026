/** 아이폰·아이패드 — 아이패드는 맥이라고 알려 오므로 손가락 화면인지로 가린다 */
export const IS_IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
