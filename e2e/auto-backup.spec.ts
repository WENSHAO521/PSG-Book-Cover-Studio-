import { type Page } from '@playwright/test';
import { expect, test } from './nativeStorageFixture';
import { newBook } from './helpers';

// Exercise actual persistent directory handles, not a mocked synchronization result.

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(400); } if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

/** 用瀏覽器私有檔案系統（OPFS）假裝使用者選的資料夾：跟真的資料夾是同一套 API。 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('Google 雲端硬碟-書庫備份', { create: true });
  });
});

const backupFiles = (page: Page) => page.evaluate(async () => {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Google 雲端硬碟-書庫備份', { create: true });
  const out: string[] = [];
  for await (const name of (dir as unknown as { keys: () => AsyncIterable<string> }).keys()) out.push(name);
  return out;
});

test('資料夾自動同步，另存的舊格式備份仍可手動還原', async ({ page }) => {
  test.setTimeout(120_000);
  page.on('crash',()=>console.log('backup-browser-event: renderer crashed'));
  page.on('pageerror',e=>console.log('backup-browser-event:',e.message));
  await newBook(page);
  await page.goto('/#/');
  const status = page.getByTestId('backup-status');
  await expect(status).toHaveText('還沒有備份');
  await shot(page, '01-書庫-未開啟');

  await page.getByRole('button', { name: '備份與還原' }).click();
  const dlg = page.getByRole('dialog', { name: '書庫備份與還原' });
  await shot(page, '02-對話框-選資料夾');
  await dlg.getByRole('button', { name: '選擇備份資料夾…' }).click();
  await expect(dlg.getByTestId('backup-folder')).toHaveText('Google 雲端硬碟-書庫備份',{timeout:20_000});
  await expect(dlg.getByTestId('backup-sync-state')).toContainText('自動同步已啟用',{timeout:30_000});
  await expect(dlg.locator('.dialog-alert')).toHaveCount(0);
  expect(await backupFiles(page)).toContain('PSG Cloud Sync 2.0');
  await dlg.getByRole('button', { name: '另存手動備份' }).click();
  const manualBackups = dlg.getByRole('list', { name: '備份資料夾裡的備份', exact: true });
  await expect(manualBackups.getByRole('listitem')).toHaveCount(1);
  expect((await backupFiles(page)).some((n) => n.startsWith('全景印務手動備份-') && n.endsWith('.qjyw-library.json'))).toBe(true);
  await shot(page, '03-對話框-已開啟');
  await dlg.getByRole('button', { name: '關閉' }).click();
  await expect(status).toHaveText(/同步：剛剛/);
  await shot(page, '04-書庫-狀態');

  // 刪掉這本書，再從資料夾裡的備份還原
  const title = await page.locator('.lib-card-title').first().textContent();
  await page.locator('.lib-card').first().hover();
  await page.locator('.lib-card').first().getByRole('button', { name: '刪除' }).click();
  await expect(page.locator('.lib-card')).toHaveCount(0);
  await page.getByRole('button', { name: '備份與還原' }).click();
  // The sync recycle bin also uses .bk-files and precedes the manual backup list.
  // Select the actual saved backup by its accessible list name, not DOM order.
  await expect(manualBackups.getByRole('listitem')).toHaveCount(1);
  await manualBackups.getByRole('button', { name: '還原…', exact: true }).click();
  await expect(dlg.getByTestId('restore-plan')).toContainText('書庫沒有的 1 本會加回');
  await shot(page, '05-還原確認');
  await dlg.getByRole('button', { name: '還原', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '已從備份還原：加回 1 本' })).toBeVisible();
  await expect(page.locator('.lib-card-title').first()).toHaveText(title!);

  // 重新整理後資料夾仍記得，狀態照樣顯示
  await page.reload();
  await expect(status).toHaveText(/同步/);
});

// Record actual browser state on failure; do not substitute a mock sync result.
test.afterEach(async({page},info)=>{
  if(info.status===info.expectedStatus)return;
  const dialog=page.getByRole('dialog',{name:'書庫備份與還原'});
  const view=await dialog.innerText({timeout:1000}).catch(()=>'(dialog not open)');
  const storage=await page.evaluate(async()=>{
    try{
      const url='/src/core/storage.ts';
      const {loadBackupDir}=await import(url) as typeof import('../src/core/storage');
      const binding=await loadBackupDir<{name?:string;handle:FileSystemDirectoryHandle}>();
      const root=await navigator.storage.getDirectory();
      const dirs:string[]=[];
      for await(const entry of (root as unknown as {values:()=>AsyncIterable<FileSystemHandle>}).values())dirs.push(entry.name);
      return {savedName:binding?.name,handleName:binding?.handle?.name,rootDirectories:dirs};
    }catch(e){return {error:String(e)};}
  }).catch(e=>({error:String(e)}));
  await info.attach('backup-diagnostic',{body:JSON.stringify({view,storage},null,2),contentType:'application/json'});
  console.log('backup-diagnostic',JSON.stringify({view,storage}));
});
