import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Printer, X } from 'lucide-react';
import { fetchDocument } from '../../../lib/api';
import { IS_IOS } from '../../../lib/device';
import { Skeleton } from '../../ui';
import p from './docPreview.module.css';

/** A4 한 쪽(96dpi) — 문서는 210mm × 297mm로 그려져 온다 */
const A4 = { w: 794, h: 1123 };
const MAX_ZOOM = 4;

/** 아이폰이 문서 속 전화번호를 파란 링크로 바꿔도 원래 글자 모양 그대로 */
const PLAIN_LINKS =
  'a[x-apple-data-detectors],a[href^="tel:"]{color:inherit!important;text-decoration:none!important}';

/**
 * 아이폰·아이패드 인쇄 — 문서의 '여백 없음'을 무시하고 여백과 주소·날짜 줄을 붙여서, A4에 꽉 찬 쪽이
 * 다음 장으로 넘친다(2쪽 → 4쪽). 내용 너비를 종이에 맞춰 줄이는 점을 이용해, 바탕을 쪽보다 넓게 잡아
 * 쪽이 조금 작아지게 한다 — 한 장에 한 쪽
 */
const IOS_PRINT =
  '@media print{html,body{width:226mm!important;margin:0!important}.page{margin:0 auto!important;break-inside:avoid;page-break-after:auto!important}.page~.page{break-before:page}}';

/** 문서 HTML을 쪽마다 하나씩 — 머리(글꼴·모양)는 그대로 두고 그 쪽만 남긴다 */
function splitPages(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const pages = [...doc.querySelectorAll('.page')].map((x) => x.outerHTML);
  const head = `${doc.head.innerHTML}<style>${PLAIN_LINKS}html,body{margin:0!important;background:#fff!important;overflow:hidden!important}.toolbar{display:none!important}.page{margin:0!important;box-shadow:none!important}</style>`;
  return (pages.length ? pages : [doc.body.innerHTML]).map(
    (body) => `<!doctype html><html lang="ko"><head>${head}</head><body>${body}</body></html>`,
  );
}

/** 인쇄할 문서 — 모든 쪽을 원래 모양대로. 제목이 PDF 파일 이름이 된다 */
function printable(html: string, fileName: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.title = fileName;
  const style = doc.createElement('style');
  style.textContent = `.toolbar{display:none!important}${PLAIN_LINKS}${IS_IOS ? IOS_PRINT : ''}`;
  doc.head.append(style);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

/** 아래 단추줄이 쪽을 넘길 때 쓴다 */
export interface PageNav {
  at: number;
  last: number;
  go: (n: number) => void;
}

export interface SignSpot {
  signed: boolean;
  /** 서명 칸 단추 이름 — 서명 전에는 칸 위에 글자로도 보인다 */
  label: string;
  onSign: () => void;
}

/** 문서 한 쪽 — 종이 크기로 그린 뒤 줄여서 보여 준다. 손가락은 바깥이 받는다(넘기기·확대) */
function Paper({
  html,
  scale,
  title,
  sign,
}: {
  html: string;
  scale: number;
  title: string;
  /** 이 쪽에 서명 칸이 있으면 그 위에 누르는 자리를 얹는다 */
  sign?: SignSpot;
}) {
  const [area, setArea] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  /** 문서가 그려진 뒤 서명 칸 자리를 잰다(동의 줄 + 서명 줄) */
  const measure = (doc: Document | null) => {
    const r = [...(doc?.querySelectorAll('[data-sign-area]') ?? [])].map((x) =>
      x.getBoundingClientRect(),
    );
    if (!r.length) return setArea(null);
    const x = Math.min(...r.map((b) => b.left));
    const y = Math.min(...r.map((b) => b.top));
    setArea({
      x,
      y,
      w: Math.max(...r.map((b) => b.right)) - x,
      h: Math.max(...r.map((b) => b.bottom)) - y,
    });
  };
  return (
    <span className={p.paper} style={{ width: A4.w * scale, height: A4.h * scale }}>
      <iframe
        title={title}
        srcDoc={html}
        // 문서 안 스크립트는 막는다
        sandbox="allow-same-origin"
        tabIndex={-1}
        onLoad={sign ? (e) => measure(e.currentTarget.contentDocument) : undefined}
        style={{ width: A4.w, height: A4.h, transform: `scale(${scale})` }}
      />
      {sign && area && (
        <button
          type="button"
          className={p.signSpot}
          data-signed={sign.signed || undefined}
          style={{
            left: area.x * scale - 3,
            top: area.y * scale - 2,
            width: area.w * scale + 6,
            height: area.h * scale + 4,
          }}
          onClick={sign.onSign}
          aria-label={sign.label}
        >
          {!sign.signed && <span>{sign.label}</span>}
        </button>
      )}
    </span>
  );
}

/**
 * 견적서 미리보기 — 화면 전체. 한 쪽씩 화면에 맞춰 보이고 좌우로 밀거나 화살표·아래 작은 그림으로 넘긴다.
 * 두 손가락으로 벌리거나 두 번 두드리면 커진다.
 */
export function DocPreview({
  path,
  load = fetchDocument,
  title,
  date,
  fileName,
  onClose,
  transform,
  onHtml,
  sign,
  footer,
  children,
}: {
  /** 문서 주소(/estimates/:id/document) */
  path: string;
  /** 문서를 받아 오는 법 — 고객 화면은 로그인 없이 받는다 */
  load?: (path: string) => Promise<string>;
  title: string;
  date?: string | null;
  /** PDF로 저장할 때 파일 이름(확장자 없이) */
  fileName: string;
  /** 없으면 닫기 단추도 없다(고객 화면) */
  onClose?: () => void;
  /** 보여 주기 전에 문서를 고친다(아직 올리지 않은 서명 넣기) */
  transform?: (html: string) => string;
  /** 받은 문서 그대로 */
  onHtml?: (html: string) => void;
  /** 고객 서명 자리 — 계약서 만들기에서만 */
  sign?: SignSpot;
  /** 맨 아래 고정 — 있으면 작은 쪽 그림 대신 */
  footer?: ReactNode | ((nav: PageNav) => ReactNode);
  /** 이 화면 위에 뜨는 창(서명·업로드) */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [raw, setRaw] = useState<string | null>(null);
  const html = useMemo(() => (raw && transform ? transform(raw) : raw), [raw, transform]);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pages = useMemo(() => (html ? splitPages(html) : []), [html]);
  const paper = useMemo(() => (html ? printable(html, fileName) : ''), [html, fileName]);
  const printer = useRef<HTMLIFrameElement>(null);
  const last = Math.max(0, pages.length - 1);
  const heard = useRef(onHtml);
  heard.current = onHtml;

  useEffect(() => {
    let alive = true;
    load(path)
      .then((h) => {
        if (!alive) return;
        setRaw(h);
        heard.current?.(h);
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : t('est.docError')));
    return () => {
      alive = false;
    };
  }, [path, load, t]);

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

  /** 인쇄 창 — 거기서 'PDF로 저장'·공유를 고른다. 파일 이름은 바깥 제목을 따르기도 해서 잠깐 같이 바꾼다 */
  const print = () => {
    const prev = document.title;
    document.title = fileName;
    printer.current?.contentWindow?.focus();
    printer.current?.contentWindow?.print();
    setTimeout(() => (document.title = prev), 1000);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose?.();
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
        {footer ? (
          <button
            type="button"
            className={p.pdf}
            disabled={!html}
            onClick={print}
            title={t('ui.doc.printTip')}
          >
            <Printer size={16} aria-hidden />
            PDF
          </button>
        ) : (
          date && <span className={p.date}>{date}</span>
        )}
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
        {!footer && (
          <button
            type="button"
            className={`${p.round} ${p.first}`}
            disabled={!html}
            onClick={print}
            aria-label={t('ui.doc.print')}
            title={t('ui.doc.printTip')}
          >
            <Printer size={20} />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            className={footer ? `${p.round} ${p.first}` : p.round}
            onClick={onClose}
            aria-label={t('plan.close')}
          >
            <X size={22} />
          </button>
        )}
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
                    <Paper html={h} scale={fit * zoom} title={`${title} ${i + 1}`} sign={sign} />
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

      {/* 인쇄용 — 누르는 순간 바로 인쇄 창이 뜨게 미리 그려 둔다(화면에는 안 보임) */}
      {paper && (
        <iframe
          ref={printer}
          className={p.printer}
          title={t('ui.doc.print')}
          srcDoc={paper}
          sandbox="allow-same-origin allow-modals"
          tabIndex={-1}
          aria-hidden
        />
      )}

      {footer && (
        <div className={p.foot}>
          {typeof footer === 'function' ? footer({ at, last, go }) : footer}
        </div>
      )}
      {!footer && pages.length > 1 && (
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
      {children}
    </div>,
    document.body,
  );
}
