import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eraser } from 'lucide-react';
import styles from './signaturePad.module.css';

/** 글씨 둘레의 빈 자리를 잘라 낸 PNG — 계약서 서명 칸에 크게 들어가게 */
function inkOnly(c: HTMLCanvasElement): string {
  const { width: w, height: h } = c;
  const px = c.getContext('2d')?.getImageData(0, 0, w, h).data;
  if (!px) return c.toDataURL('image/png');
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
  if (x1 < 0) return c.toDataURL('image/png');
  const pad = 6;
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1 + pad * 2;
  out.height = y1 - y0 + 1 + pad * 2;
  out.getContext('2d')?.drawImage(c, pad - x0, pad - y0);
  return out.toDataURL('image/png');
}

/** 서명 칸 — 손가락·마우스로 그린다(포인터 이벤트). 고객 서명 링크·현장 앱이 같이 쓴다 */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const drawn = useRef(false);
  const [ink, setInk] = useState(false);

  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = width * ratio;
    c.height = height * ratio;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const clear = () => {
    const c = ref.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    drawn.current = false;
    setInk(false);
    onChange(null);
  };

  return (
    <div className={styles.padWrap}>
      <canvas
        ref={ref}
        className={styles.pad}
        aria-label={t('sign.pad')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const ctx = e.currentTarget.getContext('2d');
          const p = pos(e);
          ctx?.beginPath();
          ctx?.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext('2d');
          const p = pos(e);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
          drawn.current = true;
        }}
        onPointerUp={(e) => {
          drawing.current = false;
          if (!drawn.current) return;
          setInk(true);
          onChange(inkOnly(e.currentTarget));
        }}
      />
      {!ink && <span className={styles.padHint}>{t('sign.signHere')}</span>}
      <button type="button" className={styles.padClear} onClick={clear}>
        <Eraser size={14} /> {t('sign.clear')}
      </button>
    </div>
  );
}
