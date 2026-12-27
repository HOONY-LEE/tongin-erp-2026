import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { launch } from 'puppeteer-core';

/** 문자 한 통에 붙일 수 있는 그림 수(한국AI통신) */
export const MAX_PHOTOS = 3;
/** 한 장 300KB까지 — 조금 남겨 둔다 */
const MAX_BYTES = 290_000;
/** A4 한 쪽(96dpi) */
const PAGE = { width: 794, height: 1123 };
/**
 * 사진 문자는 용량뿐 아니라 가로·세로도 한도가 있다(넘으면 통신사가 '메시지 형식 오류'로 버린다).
 * large = 1500×1440 안(1016×1437), small = 1000×1000 안(705×997) — large가 실패했을 때 다시 보낼 크기.
 */
const SCALE = { large: 1.28, small: 0.888 };
export type PhotoSize = keyof typeof SCALE;
const TIMEOUT = 25_000;
const KEEP_MS = 24 * 3_600_000;
const KEEP_MAX = 20;

export interface ContractPhotos {
  photos: Buffer[];
  /** 모든 쪽이 다 들어갔는지(3쪽이 넘으면 앞 3쪽만) */
  whole: boolean;
}

/**
 * 계약서 HTML → 쪽마다 사진(JPG) — 링크를 누르지 않아도 문자에서 바로 보이게.
 * 서버의 크롬(CHROMIUM_PATH)으로 그린다. 크롬이 없으면 available=false이고 문자는 글만 나간다.
 * 메모리를 아끼려고 한 번에 하나씩 그리고 끝나면 바로 끈다.
 */
@Injectable()
export class ContractPhotoService {
  private readonly logger = new Logger('ContractPhoto');
  private readonly browser = process.env.CHROMIUM_PATH;
  private readonly cache = new Map<string, { at: number; photos: Promise<ContractPhotos> }>();
  private queue: Promise<unknown> = Promise.resolve();

  readonly available = !!this.browser && existsSync(this.browser);

  /** 같은 문서는 하루 동안 다시 그리지 않는다 */
  photos(html: string, size: PhotoSize = 'large'): Promise<ContractPhotos> {
    const key = `${size}:${createHash('sha256').update(html).digest('hex')}`;
    const now = Date.now();
    for (const [k, v] of this.cache)
      if (now - v.at > KEEP_MS || (this.cache.size >= KEEP_MAX && k !== key)) this.cache.delete(k);
    const had = this.cache.get(key);
    if (had) return had.photos;
    const photos = this.queue.then(() => this.draw(html, size));
    this.queue = photos.catch(() => undefined);
    this.cache.set(key, { at: now, photos });
    photos.catch(() => this.cache.delete(key));
    return photos;
  }

  private async draw(html: string, size: PhotoSize): Promise<ContractPhotos> {
    if (!this.available) throw new Error('크롬이 없습니다(CHROMIUM_PATH)');
    const started = Date.now();
    const browser = await launch({
      executablePath: this.browser,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-zygote'],
      timeout: TIMEOUT,
      protocolTimeout: TIMEOUT,
    });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(TIMEOUT);
      await page.setJavaScriptEnabled(false);
      // 문서에 든 그림(data:)만 쓰고 바깥 주소는 부르지 않는다
      await page.setRequestInterception(true);
      page.on('request', (r) => {
        const inside = r.url().startsWith('data:') || r.url() === 'about:blank';
        void (inside ? r.continue() : r.abort());
      });
      await page.setViewport({ ...PAGE, deviceScaleFactor: SCALE[size] });
      await page.setContent(html, { waitUntil: 'load' });
      await page.addStyleTag({
        content:
          'body{background:#fff!important}.toolbar{display:none!important}.page{margin:0!important;box-shadow:none!important}',
      });
      const out: Buffer[] = [];
      const pages = await page.$$('.page');
      for (const el of pages.slice(0, MAX_PHOTOS)) {
        let shot: Buffer | null = null;
        for (const quality of [90, 80, 70, 58, 46]) {
          shot = Buffer.from(await el.screenshot({ type: 'jpeg', quality }));
          if (shot.length <= MAX_BYTES) break;
        }
        if (!shot || shot.length > MAX_BYTES) throw new Error('사진이 300KB를 넘습니다');
        out.push(shot);
      }
      if (!out.length) throw new Error('문서에 쪽이 없습니다');
      this.logger.log(
        `계약서 사진(${size}) ${out.map((b) => `${Math.round(b.length / 1024)}KB`).join('·')} ${Date.now() - started}ms`,
      );
      return { photos: out, whole: pages.length <= MAX_PHOTOS };
    } finally {
      await browser.close().catch(() => browser.process()?.kill('SIGKILL'));
    }
  }
}
