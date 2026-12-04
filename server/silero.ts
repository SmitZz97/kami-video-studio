import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { uploadDir } from './assets';
import { ffmpeg } from './process';

export const speechRequest = z.object({
  text: z.string().trim().min(1).max(2000),
  speaker: z.enum([
    'ru_dmitriy',
    'ru_anatoliy',
    'ru_bogdan',
    'ru_larisa',
    'ru_zhadyra',
  ]),
  tempo: z.number().min(0.75).max(1.25),
});

export function sileroConfigured() {
  return Boolean(
    process.env.KAMI_SILERO_MODEL &&
      /^[0-9a-f]{64}$/i.test(process.env.KAMI_SILERO_SHA256 ?? ''),
  );
}

export async function synthesize(input: z.infer<typeof speechRequest>) {
  if (!sileroConfigured())
    throw new Error('Укажите локальный пакет Silero v5_cis_base и его SHA-256');
  const id = randomUUID();
  const raw = join(uploadDir, '.' + id + '.wav');
  const name = id + '.wav';
  const output = join(uploadDir, name);
  try {
    await new Promise<void>((ok, fail) => {
      const child = spawn(
        process.env.KAMI_PYTHON ||
          (process.platform === 'win32' ? 'python.exe' : 'python3'),
        [
          resolve('scripts/silero-cis.py'),
          resolve(process.env.KAMI_SILERO_MODEL!),
          process.env.KAMI_SILERO_SHA256!,
          raw,
        ],
        { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] },
      );
      let detail = '';
      const timeout = setTimeout(() => child.kill(), 180000);
      child.stderr.on('data', (chunk) => {
        detail = (detail + chunk).slice(-1500);
      });
      child.stdin.on('error', (error) => {
        if ((error as NodeJS.ErrnoException).code !== 'EPIPE') fail(error);
      });
      child.on('error', fail);
      child.on('close', (code) => {
        clearTimeout(timeout);
        if (code === 0) ok();
        else fail(new Error(detail || 'Silero не завершил синтез'));
      });
      child.stdin.end(JSON.stringify(input));
    });
    await ffmpeg([
      '-y',
      '-i',
      raw,
      '-af',
      `atempo=${input.tempo}`,
      '-c:a',
      'pcm_s16le',
      output,
    ]);
    return name;
  } catch (error) {
    await rm(output, { force: true });
    throw error;
  } finally {
    await rm(raw, { force: true });
  }
}
