// 마감 캘린더(지점 하나씩)
import { defineNs } from './define';

export default defineNs({
  ko: {
    sub: '지점 이름을 눌러 다른 지점 달력을 볼 수 있어요. 날짜를 누르면 마감하거나 풀 수 있고, 누가 바꿨는지 기록이 남아요.',
    closedN: '이번 달 마감 {{v0}}일',
    allClosed: '전체 마감',
    allClosedHint: '모든 지점을 막은 전체 마감이에요. 상담 콘솔 달력에서 풀어 주세요.',
    dayTitle: '{{v0}}월 {{v1}}일 · {{v2}}',
    doClose: '이 날 마감하기',
    doOpen: '마감 풀기(여유로)',
    closedDone: '마감했어요',
    openDone: '마감을 풀었어요',
    readOnly: '이 지점 마감은 바꿀 수 없어요(보기만).',
  },
  en: {
    sub: 'Click the branch name to switch branches. Click a date to close or reopen it; every change is logged.',
    closedN: '{{v0}} closed days this month',
    allClosed: 'All closed',
    allClosedHint: 'This is a closure for all branches. Reopen it from the call console calendar.',
    dayTitle: '{{v0}}/{{v1}} · {{v2}}',
    doClose: 'Close this day',
    doOpen: 'Reopen',
    closedDone: 'Closed',
    openDone: 'Reopened',
    readOnly: 'You can only view this branch’s closures.',
  },
  zh: {
    sub: '点击门店名称可切换门店日历。点击日期可截止或解除，所有更改都会记录。',
    closedN: '本月截止 {{v0}} 天',
    allClosed: '全部截止',
    allClosedHint: '这是所有门店的截止。请在咨询控制台日历中解除。',
    dayTitle: '{{v0}}月{{v1}}日 · {{v2}}',
    doClose: '截止这一天',
    doOpen: '解除截止',
    closedDone: '已截止',
    openDone: '已解除截止',
    readOnly: '只能查看此门店的截止。',
  },
});
