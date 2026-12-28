import { useEffect } from 'react';
import { MOVING_TERMS_TITLE } from '../components/estimate/doc/contractTerms';
import { MovingTerms } from '../components/estimate/doc/MovingTerms';
import styles from './publicTerms.module.css';

/** 이사화물 표준약관 — 고객이 문자로 받은 링크(/terms). 로그인 없이 연다. 계약에 붙는 글이라 번역하지 않는다 */
export default function PublicTerms() {
  const [title, no] = MOVING_TERMS_TITLE.split(/ (?=\()/);
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
  return (
    <main className={styles.page} lang="ko">
      <article className={styles.paper}>
        <header className={styles.head}>
          <h1>{title}</h1>
          <span>{no}</span>
        </header>
        <MovingTerms />
      </article>
    </main>
  );
}
