import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import type { StatementDoc } from '@tongin/shared';
import { Button, Skeleton } from '../components/ui';
import { SERVICE_UNAVAILABLE, toApiError } from '../lib/api';
import { statementHtml, statementTitle } from '../lib/statementSheet';
import styles from './publicStatement.module.css';

/** 지점이 문자로 받은 정산서 링크 — 로그인 없이 보고 인쇄·PDF로 저장한다 */
export default function PublicStatement() {
  const { token = '' } = useParams();
  const { t } = useTranslation();
  const [doc, setDoc] = useState<StatementDoc | null>(null);
  const [error, setError] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`/api/public/statement/${encodeURIComponent(token)}`);
        if (!res.ok) throw await toApiError(res, '/public/statement');
        setDoc((await res.json()) as StatementDoc);
      } catch (e) {
        setError(e instanceof TypeError ? SERVICE_UNAVAILABLE : (e as Error).message);
      }
    })();
  }, [token]);
  const html = useMemo(() => (doc ? statementHtml(doc, t) : ''), [doc, t]);
  /** 휴대폰에서도 종이 한 장이 폭에 다 들어오게 줄인다(두 손가락으로 키워 본다) */
  const fit = useCallback(() => {
    const f = frame.current;
    const box = f?.parentElement;
    if (!f?.contentDocument?.body || !box) return;
    const h = f.contentDocument.body.offsetHeight + 2;
    const scale = Math.min(1, box.clientWidth / f.offsetWidth);
    f.style.height = `${h}px`;
    f.style.transform = `scale(${scale})`;
    box.style.height = `${Math.ceil(h * scale) + 2}px`;
  }, []);
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);
  if (error) return <p className={styles.error}>{error}</p>;
  if (!doc) return <Skeleton height={400} />;
  return (
    <main className={styles.page}>
      <header>
        <h1>{statementTitle(doc, t)}</h1>
        <Button
          variant="secondary"
          onClick={() => {
            frame.current?.contentWindow?.focus();
            frame.current?.contentWindow?.print();
          }}
        >
          <Printer size={16} />
          {t('stmt.print')}
        </Button>
      </header>
      <div className={styles.paper}>
        <iframe ref={frame} title={statementTitle(doc, t)} srcDoc={html} onLoad={fit} />
      </div>
    </main>
  );
}
