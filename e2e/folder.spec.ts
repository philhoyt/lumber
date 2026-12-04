/**
 * The linked folder on disk. The native folder picker cannot be driven, so the browser's
 * own private file system stands in: a real directory handle the app can store and write.
 */
import { expect, test, type Page } from '@playwright/test';
import { openBench } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<unknown> }).showDirectoryPicker =
      () => navigator.storage.getDirectory();
  });
});

/** Read a file from the stand-in folder. */
const readFile = (page: Page, name: string) =>
  page.evaluate(async (n) => {
    const dir = await navigator.storage.getDirectory();
    const file = await (await dir.getFileHandle(n)).getFile();
    return file.text();
  }, name);

/** Write a file into the stand-in folder, as an editor on disk would. */
const writeFile = (page: Page, name: string, text: string) =>
  page.evaluate(
    async ([n, t]) => {
      const dir = await navigator.storage.getDirectory();
      const w = await (await dir.getFileHandle(n, { create: true })).createWritable();
      await w.write(t);
      await w.close();
    },
    [name, text] as const,
  );

test('import from the folder adds new files and refreshes a changed open project', async ({
  page,
}) => {
  await openBench(page);
  await page.keyboard.press('Control+o');
  await page.getByRole('button', { name: 'Save to a folder on disk' }).click();
  await expect(page.locator('.projects-dlg')).toContainText('1 project written');

  // The app mirrored the open project; edit that file on "disk" and add another.
  const text = await readFile(page, 'Workbench (sample).json');
  const doc = JSON.parse(text) as { parts: { name: string }[] };
  doc.parts = doc.parts.slice(0, 3);
  await writeFile(page, 'Workbench (sample).json', JSON.stringify(doc));
  await writeFile(
    page,
    'From Claude.json',
    JSON.stringify({
      version: 2,
      parts: [{ id: 1, stock: '2x4', len: 48, pos: [0, 0, 0], q: [0, 0, 0, 1], name: 'Rail' }],
    }),
  );

  await page.getByRole('button', { name: 'Import from folder' }).click();
  await expect(page.locator('.projects-dlg')).toContainText('1 new project, 1 updated');
  await expect(page.locator('.proj-row', { hasText: 'From Claude' })).toBeVisible();
  // The open project took the file's contents.
  await expect(page.locator('#stat')).toContainText('3 parts');

  // Nothing changed since: the import says so and leaves the projects alone.
  await page.getByRole('button', { name: 'Import from folder' }).click();
  await expect(page.locator('.projects-dlg')).toContainText('Nothing new or changed');
});
