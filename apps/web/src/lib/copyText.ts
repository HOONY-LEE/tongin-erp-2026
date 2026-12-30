/** 클립보드에 복사 — 권한이 없는 환경(비 HTTPS 등)은 옛 방식으로. 성공했는지 돌려준다 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      // execCommand는 실패해도 예외 대신 false를 돌려준다 — 반환값을 반드시 봐야 한다.
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }
}
