/**
 * 交印 PDF 的可點擊目錄：每頁加錨點，目錄條目加一個蓋滿整行的透明連結指向目標頁。
 * 只在列印用的 DOM 裡加（預覽不加，免得點了改掉網址的路由）；瀏覽器存 PDF 時寫成內部連結。
 */
export function printLinks(html: string, volume: number, index: number): string {
  return html
    .replace(` data-index="${index}"`, ` id="pdfp-${volume}-${index}" data-index="${index}"`)
    .replace(/ data-toc-page="(\d+)">/g, (_, n: string) => ` data-toc-page="${n}"><a class="ip-toc-link" href="#pdfp-${volume}-${n}" tabindex="-1" aria-hidden="true"></a>`);
}

