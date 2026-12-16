// 숫자 계산기(키패드) 창 — 통인 FIELD 숫자 칸을 누르면 뜬다
import { defineNs } from './define';

export default defineNs({
  ko: {
    close: '닫기',
    hangul: '한글',
    won: '원',
    moneyPh: '금액을 입력해 주세요',
    back: '한 글자 지우기',
    clear: '모두 지우기',
    clearShort: '지움',
    reset: '초기화',
    ok: '확인',
    input: '{{v0}} 입력',
  },
  en: {
    close: 'Close',
    hangul: 'In words',
    won: 'KRW',
    moneyPh: 'Enter an amount',
    back: 'Delete one digit',
    clear: 'Clear all',
    clearShort: 'Clear',
    reset: 'Reset',
    ok: 'OK',
    input: 'Enter {{v0}}',
  },
  zh: {
    close: '关闭',
    hangul: '读法',
    won: '韩元',
    moneyPh: '请输入金额',
    back: '删除一位',
    clear: '全部清除',
    clearShort: '清除',
    reset: '重置',
    ok: '确认',
    input: '输入{{v0}}',
  },
});
