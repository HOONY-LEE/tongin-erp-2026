import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Boxes,
  Building,
  ChevronLeft,
  ChevronRight,
  ConciergeBell,
  FileClock,
  ListChecks,
  Play,
} from 'lucide-react';
import { usePhoneTitle, useShell } from './AppShell';
import { PROMO_DOCS, PROMO_VIDEOS, type PromoDocKey } from './promo';
import s from './planner.module.css';

const DOC_ICON: Record<PromoDocKey, { icon: ReactNode; color: string }> = {
  company: { icon: <Building size={24} />, color: '#3a6ff0' },
  products: { icon: <Boxes size={24} />, color: '#ff7a3d' },
  movejeu: { icon: <ConciergeBell size={24} />, color: '#7b61ff' },
  checklist: { icon: <ListChecks size={24} />, color: '#2f9e5b' },
};

/** 화면 이름 — 폰은 위쪽 줄에, 태블릿은 본문 위에(뒤로 단추와 함께) */
function PromoHead({ title, back }: { title: string; back: string }) {
  const { t } = useTranslation();
  const { go } = useShell();
  usePhoneTitle(title);
  return (
    <div className={s.promoHead}>
      <button
        type="button"
        className={s.iconBtn}
        onClick={() => go(back)}
        aria-label={t('plan.back')}
      >
        <ChevronLeft size={26} />
      </button>
      <h1>{title}</h1>
    </div>
  );
}

/** 홍보 자료 — 회사 자료와 홍보 영상 목록 */
export default function PlannerPromo() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <>
      <PromoHead title={t('plan.promo.title')} back="/" />
      <section className={s.promoSection}>
        <h2 className={s.sectionTitle}>{t('plan.promo.docsTitle')}</h2>
        <div className={s.promoDocs}>
          {PROMO_DOCS.map((k) => (
            <button
              key={k}
              type="button"
              className={s.menuCard}
              onClick={() => navigate(`/promo/docs/${k}`)}
            >
              <span
                className={s.menuIcon}
                style={{ background: `${DOC_ICON[k].color}1a`, color: DOC_ICON[k].color }}
              >
                {DOC_ICON[k].icon}
              </span>
              <span className={s.menuText}>
                <span className={s.menuTitle}>{t(`plan.promo.docs.${k}`)}</span>
                <span className={s.menuDesc}>{t(`plan.promo.docs.${k}Desc`)}</span>
              </span>
              <ChevronRight size={22} className={s.muted} aria-hidden />
            </button>
          ))}
        </div>
      </section>

      <section className={s.promoSection}>
        <h2 className={s.sectionTitle}>{t('plan.promo.videosTitle')}</h2>
        <div className={s.promoVideos}>
          {PROMO_VIDEOS.map((v) => (
            <button
              key={v.key}
              type="button"
              className={s.videoCard}
              disabled={!v.youtube}
              onClick={() => navigate(`/promo/videos/${v.key}`)}
            >
              <span className={s.videoThumb}>
                {v.youtube ? (
                  <>
                    <img
                      src={`https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg`}
                      alt=""
                      loading="lazy"
                    />
                    <span className={s.videoPlay} aria-hidden>
                      <Play size={20} fill="currentColor" />
                    </span>
                  </>
                ) : (
                  <span className={s.muted}>{t('plan.promo.soon')}</span>
                )}
              </span>
              <span className={s.videoName}>{t(`plan.promo.videos.${v.key}`)}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

/** 회사 자료 하나 — 내용은 본사에서 받는 대로 넣는다 */
export function PromoDoc() {
  const { t } = useTranslation();
  const { key } = useParams();
  const doc = PROMO_DOCS.find((k) => k === key);
  if (!doc) return <Navigate to="/promo" replace />;
  return (
    <>
      <PromoHead title={t(`plan.promo.docs.${doc}`)} back="/promo" />
      <div className={s.empty}>
        <FileClock size={40} strokeWidth={1.5} aria-hidden />
        <div className={s.emptyTitle}>{t('plan.promo.docSoon')}</div>
        <div>{t('plan.promo.docSoonHint')}</div>
      </div>
    </>
  );
}

/** 영상 하나 — 크게 보고, 아래에서 다른 영상으로 바로 넘어간다 */
export function PromoVideo() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { key } = useParams();
  const video = PROMO_VIDEOS.find((v) => v.key === key);
  if (!video?.youtube) return <Navigate to="/promo" replace />;
  const name = t(`plan.promo.videos.${video.key}`);
  return (
    <>
      <PromoHead title={name} back="/promo" />
      <div className={s.videoFrame}>
        <iframe
          key={video.youtube}
          src={`https://www.youtube-nocookie.com/embed/${video.youtube}?playsinline=1&rel=0`}
          title={name}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
      <section className={s.promoSection}>
        <h2 className={s.sectionTitle}>{t('plan.promo.others')}</h2>
        <div>
          {PROMO_VIDEOS.filter((v) => v.youtube && v.key !== video.key).map((v) => (
            <button
              key={v.key}
              type="button"
              className={s.videoRow}
              onClick={() => navigate(`/promo/videos/${v.key}`, { replace: true })}
            >
              <img src={`https://i.ytimg.com/vi/${v.youtube}/mqdefault.jpg`} alt="" />
              <span>{t(`plan.promo.videos.${v.key}`)}</span>
              <ChevronRight size={20} className={s.muted} aria-hidden />
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
