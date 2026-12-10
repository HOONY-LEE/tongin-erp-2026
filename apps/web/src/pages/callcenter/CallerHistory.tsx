import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History } from 'lucide-react';
import { api } from '../../lib/api';
import { Skeleton } from '../../components/ui';
import { HistoryTimeline, type HistoryItem } from '../../components/customer/HistoryTimeline';
import { ChatSessionModal } from '../../components/chatbot/ChatSessionModal';
import styles from '../callcenter.module.css';

interface ChatBrief {
  id: string;
  createdAt: string;
  lastMessageAt: string | null;
  messageCount: number;
  last: { text: string; role: string } | null;
}

/**
 * 상담 화면 아래 — 이 고객의 이력(통화·접수·견적·계약…) 최근 순, 왼쪽 선으로 이어진 타임라인.
 * 지금 보고 있는 콜은 뺀다. 고객이 없어도(새 번호) 같은 크기의 카드에 '없음'을 보여 준다.
 */
export function CallerHistory({
  customerId,
  callId,
  phone,
}: {
  customerId: string | null;
  callId: string;
  /** 전화 온 번호 — 이 번호로 남긴 홈페이지 챗봇 대화도 함께 보여 준다(고객 등록 전이어도) */
  phone?: string | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const closeChat = useCallback(() => setChatId(null), []);
  useEffect(() => {
    let alive = true;
    setItems(null);
    const hist = customerId
      ? api<{ items: HistoryItem[] }>(`/customers/${customerId}/history`)
          .then((r) => r.items.filter((i) => i.link !== `/callcenter/${callId}`))
          .catch(() => [] as HistoryItem[])
      : Promise.resolve([] as HistoryItem[]);
    const chats = phone
      ? api<ChatBrief[]>(`/chat-sessions/by-phone/${encodeURIComponent(phone)}`)
          .then((rows) =>
            rows.map<HistoryItem>((c) => ({
              at: c.lastMessageAt ?? c.createdAt,
              kind: 'chat',
              title: t('bot.histTitle', { v0: c.messageCount }),
              detail: c.last?.text?.slice(0, 80) ?? null,
              link: `chat:${c.id}`,
            })),
          )
          .catch(() => [] as HistoryItem[])
      : Promise.resolve([] as HistoryItem[]);
    void Promise.all([hist, chats]).then(([h, c]) => {
      if (!alive) return;
      setItems([...h, ...c].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)));
    });
    return () => {
      alive = false;
    };
  }, [customerId, callId, phone, t]);
  const open = (l: string) => (l.startsWith('chat:') ? setChatId(l.slice(5)) : navigate(l));

  return (
    <section className={`${styles.card} ${styles.paneCard} ${styles.historyCard}`}>
      <div className={`${styles.paneHead} ${styles.sideHead}`}>
        <b>{t('cc.historyTitle')}</b>
        {customerId && (
          <button
            type="button"
            className={styles.historyMore}
            onClick={() => navigate(`/customers?detail=${customerId}`)}
          >
            {t('cc.historyMore')}
          </button>
        )}
      </div>
      <div className={styles.paneBody}>
        {items === null ? (
          <div className={styles.historySkel}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={34} radius={8} />
            ))}
          </div>
        ) : items.length ? (
          <HistoryTimeline items={items} onOpen={open} compact />
        ) : (
          <div className={styles.emptyBox}>
            <History size={22} />
            <span>{t('cc.historyEmpty')}</span>
          </div>
        )}
      </div>
      <ChatSessionModal id={chatId} onClose={closeChat} />
    </section>
  );
}
