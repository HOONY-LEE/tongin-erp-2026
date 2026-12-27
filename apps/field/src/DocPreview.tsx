import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ApiError, fetchDocument } from '@web/lib/api';
import { Skeleton } from '@web/components/ui';
import p from './docPreview.module.css';

/** A4 한 쪽(96dpi) — 문서는 210mm × 297mm로 그려져 온다 */
const A4 = { w: 794, h: 1123 };
const MAX_ZOOM = 4;

/** 문서 HTML을 쪽마다 하나씩 — 머리(글꼴·모양)는 그대로 두고 그 쪽만 남긴다 */
function splitPages(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const pages = [...doc.querySelectorAll('.page')].map((x) => x.outerHTML);
  const head = `${doc.head.innerHTML}<style>html,body{margin:0!important;background:#fff!important;overflow:hidden!important}.toolbar{display:none!important}.page{margin:0!important;box-shadow:none!important}</style>`;
  return (pages.length ? pages : [doc.body.innerHTML]).map(
    (body) => `<!doctype html><html lang="ko"><head>${head}</head><body>${body}</body></html>`,
  );
}

/** 문서 한 쪽 — 종이 크기로 그린 뒤 줄여서 보여 준다. 손가락은 바깥이 받는다(넘기기·확대) */
function Paper({ html, scale, title }: { html: string; scale: number; title: string }) {
  return (
    <span className={p.paper} style={{ width: A4.w * scale, height: A4.h * scale }}>
      <iframe
        title={title}
        srcDoc={html}
        // 문서 안 스크립트는 막는다
        sandbox="allow-same-origin"
        tabIndex={-1}
        style={{ width: A4.w, height: A4.h, transform: `scale(${scale})` }}
      />
    </span>
  );
}

/**
 * 견적서 미리보기 — 화면 전체. 한 쪽씩 화면에 맞춰 보이고 좌우로 밀거나 화살표·아래 작은 그림으로 넘긴다.
 * 두 손가락으로 벌리거나 두 번 두드리면 커진다.
 */
export function DocPreview({
  path,
  title,
  date,
  onClose,
}: {
  /** 문서 주소(/estimates/:id/document) */
  path: string;
  title: string;
  date?: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pages = useMemo(() => (html ? splitPages(html) : []), [html]);
  const last = Math.max(0, pages.length - 1);

  useEffect(() => {
    let alive = true;
    fetchDocument(path)
      .then((h) => alive && setHtml(h))
      .catch(
        (e: unknown) => alive && setError(e instanceof ApiError ? e.message : t('est.docError')),
      );
    return () => {
      alive = false;
    };
  }, [path, t]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // 화면 크기(돌리기 포함)에 맞춰 종이 크기를 다시 잰다
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const fit = Math.max(0.1, Math.min((box.w - 16) / A4.w, (box.h - 16) / A4.h));
  const go = (n: number) => {
    setAt(Math.min(last, Math.max(0, n)));
    setZoom(1);
  };

  // 손가락 — 한 손가락으로 밀면 쪽 넘기기(확대 중에는 화면 옮기기), 두 손가락은 확대
  const act = useRef({ go, at, zoom });
  useEffect(() => {
    act.current = { go, at, zoom };
  });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let from: { x: number; y: number } | null = null;
    let pinch: { gap: number; zoom: number } | null = null;
    let tapped = 0;
    const gap = (e: TouchEvent) =>
      Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
    /** 가리킨 곳이 제자리에 있게 확대한다 */
    const zoomAt = (next: number, x: number, y: number) => {
      const old = act.current.zoom;
      const z = Math.min(MAX_ZOOM, Math.max(1, next));
      if (z === old) return;
      const r = el.getBoundingClientRect();
      const [dx, dy] = [x - r.left, y - r.top];
      const to = {
        left: ((el.scrollLeft + dx) * z) / old - dx,
        top: ((el.scrollTop + dy) * z) / old - dy,
      };
      act.current.zoom = z;
      setZoom(z);
      requestAnimationFrame(() => el.scrollTo(to));
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinch = { gap: gap(e), zoom: act.current.zoom };
        from = null;
      } else if (e.touches.length === 1) {
        from = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      zoomAt(
        (pinch.zoom * gap(e)) / pinch.gap,
        (e.touches[0].clientX + e.touches[1].clientX) / 2,
        (e.touches[0].clientY + e.touches[1].clientY) / 2,
      );
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length) return;
      if (pinch) {
        pinch = null;
        return;
      }
      if (!from) return;
      const { clientX: x, clientY: y } = e.changedTouches[0];
      const [dx, dy] = [x - from.x, y - from.y];
      from = null;
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
        if (e.timeStamp - tapped < 300) {
          tapped = 0;
          e.preventDefault();
          zoomAt(act.current.zoom > 1 ? 1 : 2.2, x, y);
        } else tapped = e.timeStamp;
      } else if (act.current.zoom === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
        act.current.go(act.current.at + (dx < 0 ? 1 : -1));
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowLeft') go(at - 1);
    else if (e.key === 'ArrowRight') go(at + 1);
  };

  return createPortal(
    <div
      ref={root}
      className={p.view}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <header className={p.bar}>
        {date && <span className={p.date}>{date}</span>}
        {pages.length > 0 && (
          <div className={p.pager}>
            <button
              type="button"
              className={p.round}
              disabled={at === 0}
              onClick={() => go(at - 1)}
              aria-label={t('plan.docPrev')}
            >
              <ChevronLeft size={22} />
            </button>
            <b aria-live="polite">
              {at + 1} / {pages.length}
            </b>
            <button
              type="button"
              className={p.round}
              disabled={at === last}
              onClick={() => go(at + 1)}
              aria-label={t('plan.docNext')}
            >
              <ChevronRight size={22} />
            </button>
          </div>
        )}
        <button
          type="button"
          className={`${p.round} ${p.close}`}
          onClick={onClose}
          aria-label={t('plan.close')}
        >
          <X size={22} />
        </button>
      </header>

      <div ref={stage} className={p.stage}>
        {error ? (
          <p className={p.msg}>{error}</p>
        ) : (
          box.w > 0 && (
            <div className={p.center}>
              {pages.length ? (
                // 모두 미리 그려 두고 지금 쪽만 보인다 — 넘길 때 깜박이지 않게
                pages.map((h, i) => (
                  <div key={i} hidden={i !== at} className={p.sheet}>
                    <Paper html={h} scale={fit * zoom} title={`${title} ${i + 1}`} />
                  </div>
                ))
              ) : (
                <span role="status" aria-label={t('ui.loadingShort')}>
                  <Skeleton width={A4.w * fit} height={A4.h * fit} radius={4} />
                </span>
              )}
            </div>
          )
        )}
      </div>

      {pages.length > 1 && (
        <nav className={p.thumbs} aria-label={t('plan.docPages')}>
          {pages.map((h, i) => (
            <button
              key={i}
              type="button"
              className={p.thumb}
              aria-current={i === at ? 'page' : undefined}
              aria-label={t('plan.docPage', { n: i + 1 })}
              onClick={() => go(i)}
            >
              <Paper html={h} scale={44 / A4.w} title={`${i + 1}`} />
            </button>
          ))}
        </nav>
      )}
    </div>,
    document.body,
  );
}
