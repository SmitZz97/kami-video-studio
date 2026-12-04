import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';
import { ensureBrowser } from '@remotion/renderer';
import { ffmpeg } from '../server/process';

const scratch = await mkdtemp(join(tmpdir(), 'kami-smoke-'));
process.env.KAMI_DATA_DIR = scratch;
const { start } = await import('../server/http');
const server = await start(0);
const address = server.address();
assert.ok(address && typeof address !== 'string');
const base = `http://127.0.0.1:${address.port}`;
const available = process.env.CHROMIUM_PATH
  ? undefined
  : await ensureBrowser({});
const executablePath =
  process.env.CHROMIUM_PATH ||
  (available && 'path' in available ? available.path : undefined);
assert.ok(executablePath, 'Chromium unavailable. Set CHROMIUM_PATH.');
const browser = await chromium.launch({
  executablePath,
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 1050 },
  });
  const runtimeErrors: string[] = [];
  page.on('pageerror', (e) => runtimeErrors.push(e.message));
  await page.goto(base);
  await page
    .getByRole('heading', { name: 'Louis Vuitton Imagination' })
    .waitFor();
  const premium = await browser.newPage();
  await premium.goto(base);
  await premium
    .getByRole('button', { name: 'Шаблон Imagination Lite' })
    .click();
  await premium.getByText('Premium Lite', { exact: true }).waitFor();
  assert.ok(
    await premium.getByRole('button', { name: 'Утвердить сцену' }).isDisabled(),
  );
  const still = join(scratch, 'fixture.png');
  await ffmpeg([
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=c=navy:s=120x240',
    '-frames:v',
    '1',
    '-threads',
    '1',
    still,
  ]);
  await premium.getByLabel('Загрузить фон сцены').setInputFiles(still);
  await premium.getByRole('button', { name: 'Утвердить сцену' }).click();
  await premium.getByText('Текущая версия утверждена').waitFor();
  await premium.getByLabel('Камера').selectOption('pull');
  await premium.getByText('Ожидает утверждения', { exact: true }).waitFor();
  await premium.close();
  const captions = page.locator('[data-subtitle]');
  const checkBounds = async () => {
    const subtitle = await captions.boundingBox();
    const screen = await page.locator('.monitor > div').boundingBox();
    assert.ok(subtitle && screen);
    assert.ok(
      subtitle.x > screen.x &&
        subtitle.x + subtitle.width < screen.x + screen.width,
    );
    assert.ok(
      subtitle.y > screen.y &&
        subtitle.y + subtitle.height < screen.y + screen.height,
    );
    assert.equal(
      await captions.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.scrollHeight <= el.clientHeight,
      ),
      true,
    );
  };
  for (const [i, text] of [
    'Свежесть за гранью воображения',
    'Louis Vuitton Imagination',
    'Бергамот, чёрный чай и амброкс',
    'Элегантность без границ',
    'Доступен к заказу в KAMI PARFUM',
  ].entries()) {
    await page.locator('.timeline button').nth(i).click();
    await captions
      .getByText(text, { exact: true })
      .or(page.locator('[data-subtitle]').filter({ hasText: text }))
      .first()
      .waitFor();
    await checkBounds();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await checkBounds();
  await page.getByLabel('Субтитры', { exact: true }).uncheck();
  await captions.waitFor({ state: 'detached' });
  await page.getByLabel('Субтитры', { exact: true }).check();
  await captions.waitFor();
  await page.getByLabel('Название аромата').fill('Проверка KAMI');
  const upload = join(scratch, 'background.mp4');
  await ffmpeg([
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=c=navy:s=320x480:r=30:d=0.2',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    upload,
  ]);
  await page.getByLabel('Загрузить фон сцены').setInputFiles(upload);
  await page.getByText('Файл загружен', { exact: true }).waitFor();
  await page.getByLabel('Длина, кадры').fill('15');
  await page.getByRole('button', { name: 'Сохранить проект' }).click();
  await page.getByText('JSON сохранён').waitFor();
  const stored = await (await page.request.get(base + '/api/project')).json();
  assert.equal(stored.title, 'Проверка KAMI');
  assert.equal(stored.scenes[4].frames, 15);
  assert.equal(stored.scenes[4].media, 'video');
  await page.reload();
  await page.getByRole('heading', { name: 'Проверка KAMI' }).waitFor();
  const short = { ...stored, assets: {}, scenes: [stored.scenes[4]] };
  await page.getByLabel('Открыть JSON').setInputFiles({
    name: 'short.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(short)),
  });
  await page.getByText('JSON загружен в редактор').waitFor();
  await page.getByRole('button', { name: /Рендер MP4/ }).click();
  const link = page.getByRole('link', { name: /Скачать MP4/ });
  await link.waitFor({ timeout: 180000 }).catch(async (error) => {
    throw new Error(
      (await page.getByRole('status').textContent()) || String(error),
    );
  });
  const url = (await link.getAttribute('href'))!;
  assert.ok((await page.request.get(base + url)).ok());
  const playbackPage = await browser.newPage();
  await playbackPage.goto(base);
  const playback = await playbackPage.evaluate(async (url) => {
    const video = document.createElement('video');
    video.muted = true;
    video.src = url;
    document.body.append(video);
    await video.play();
    await new Promise<void>((ok, reject) => {
      const timer = setTimeout(
        () => reject(new Error('MP4 playback timed out')),
        5000,
      );
      video.addEventListener(
        'ended',
        () => {
          clearTimeout(timer);
          ok();
        },
        { once: true },
      );
    });
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      duration: video.duration,
    };
  }, url);
  assert.deepEqual(playback, { width: 1080, height: 1920, duration: 0.5 });
  if (process.env.DEMO_MP4) {
    const file = resolve(process.env.DEMO_MP4);
    await playbackPage.route('**/demo-check.mp4', (route) =>
      route.fulfill({ contentType: 'video/mp4', path: file }),
    );
    await playbackPage.evaluate(async () => {
      const video = document.createElement('video');
      video.muted = true;
      video.src = '/demo-check.mp4';
      document.body.append(video);
      await video.play();
      await new Promise<void>((ok, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Demo MP4 playback timed out')),
          22000,
        );
        video.addEventListener(
          'ended',
          () => {
            clearTimeout(timer);
            ok();
          },
          { once: true },
        );
      });
      if (
        video.duration !== 15 ||
        video.videoWidth !== 1080 ||
        video.videoHeight !== 1920
      )
        throw new Error('Unexpected demo metadata');
    });
  }
  assert.deepEqual(runtimeErrors, []);
  console.log(
    'Browser smoke passed: captions (desktop and mobile), upload, edit, reload, JSON import, render, download and playback.',
  );
} finally {
  await browser.close();
  server.close();
  await rm(scratch, { force: true, recursive: true });
}
