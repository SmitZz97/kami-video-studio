import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { duration, FPS, type Project } from '../src/project';
import { checkAssets } from './assets';
import { mixAudio } from './audio';
import { ffmpeg } from './process';
import { assertCommercialReady } from './premium';
import { quality } from './quality';

let bundled: Promise<string> | undefined;
function getBundle() {
  bundled ??= bundle({
    entryPoint: resolve('src/remotion.tsx'),
    onProgress: () => {},
  }).catch((error) => {
    bundled = undefined;
    throw error;
  });
  return bundled;
}
export async function render(
  project: Project,
  assetBase: string,
  output: string,
  progress = (_: number) => {},
) {
  await assertCommercialReady(project);
  await checkAssets(project);
  output = resolve(output);
  const work = await mkdtemp(join(tmpdir(), 'kami-video-'));
  const silent = join(work, 'silent.mp4');
  const audio = join(work, 'audio.wav');
  const staging = join(dirname(output), `.${crypto.randomUUID()}.mp4`);
  try {
    const serveUrl = await getBundle();
    const inputProps = { project, assetBase, audio: false };
    const browserExecutable = process.env.CHROMIUM_PATH || undefined;
    const composition = await selectComposition({
      serveUrl,
      id: 'KAMI',
      inputProps,
      browserExecutable,
    });
    await renderMedia({
      serveUrl,
      composition,
      inputProps,
      codec: 'h264',
      crf: 18,
      pixelFormat: 'yuv420p',
      muted: true,
      concurrency: Number(
        process.env.RENDER_CONCURRENCY ||
          (!project.demo && project.premiumMode === 'lite' ? 1 : 2),
      ),
      browserExecutable,
      outputLocation: silent,
      onProgress: ({ progress: p }) => progress(Math.round(p * 85)),
    });
    await mixAudio(project, audio);
    const seconds = (duration(project) / FPS).toFixed(9);
    await ffmpeg([
      '-y',
      '-i',
      silent,
      '-i',
      audio,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-t',
      seconds,
      '-movflags',
      '+faststart',
      staging,
    ]);
    progress(95);
    const report = await quality(staging, duration(project));
    if (!report.passed)
      throw new Error(`Проверка видео не пройдена: ${JSON.stringify(report)}`);
    if (
      (project.assets.voice ||
        project.assets.music ||
        project.assets.effects) &&
      !report.audio.targetMet
    ) {
      throw new Error(
        `Итоговый звук вне допуска −14 ±1 LUFS / ≤ −1 dBTP: ${JSON.stringify(report.audio)}`,
      );
    }
    await rename(staging, output);
    progress(100);
    return report;
  } finally {
    await Promise.all([
      rm(work, { recursive: true, force: true }),
      rm(staging, { force: true }),
    ]);
  }
}
