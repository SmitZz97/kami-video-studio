import { cpus, platform, totalmem } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const exec = promisify(execFile);
type GPU = { name: string; vramMiB: number | null };
async function command(binary: string, args: string[], timeout = 5000) {
  try {
    return (
      await exec(binary, args, { timeout, windowsHide: true })
    ).stdout.trim();
  } catch {
    return '';
  }
}

export function recommend(ramGiB: number, cudaMiB: number) {
  return {
    preferred: 'Premium Lite — фото и монтаж на одном потоке рендера',
    speech:
      ramGiB >= 4
        ? 'Silero v5_cis_base (CPU) — кандидат для локальной пробы'
        : 'Ручной импорт озвучки',
    video:
      ramGiB >= 32 && cudaMiB >= 24576
        ? 'Эксперимент: Wan2.2-TI2V-5B — кандидат для ComfyUI (официальный ориентир 24 ГБ VRAM при выгрузке в RAM)'
        : ramGiB >= 16 && cudaMiB >= 10240
          ? 'Эксперимент: Wan2.1-T2V-1.3B — кандидат для пробного 480p (текст → видео); для точного флакона импортируйте съёмку'
          : 'Ручной импорт — не подтверждена конфигурация для поддерживаемых Wan',
  };
}

async function windowsGraphics() {
  const dir = await mkdtemp(join(tmpdir(), 'kami-dxdiag-'));
  const xmlPath = join(dir, 'display.xml');
  try {
    await command('dxdiag.exe', ['/whql:off', '/x', xmlPath], 20000);
    const bytes = await readFile(xmlPath);
    const xml = bytes.toString(
      (bytes[0] === 0xff && bytes[1] === 0xfe) || bytes[1] === 0
        ? 'utf16le'
        : 'utf8',
    );
    return [
      ...xml.matchAll(/<DisplayDevice>([\s\S]*?)<\/DisplayDevice>/g),
    ].flatMap(([, section]) => {
      const name = section
        .match(/<CardName>([^<]+)<\/CardName>/)?.[1]
        ?.replaceAll('&amp;', '&');
      const vramMiB =
        Number(section.match(/<DedicatedMemory>\s*(\d+)\s*MB/i)?.[1]) || null;
      return name ? [{ name, vramMiB }] : [];
    });
  } catch {
    return [];
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

export async function hardware() {
  const processors = cpus();
  const ramGiB = Math.floor((totalmem() / 2 ** 30) * 10) / 10;
  const nvidia = await command('nvidia-smi', [
    '--query-gpu=name,memory.total',
    '--format=csv,noheader,nounits',
  ]);
  const cuda: GPU[] = nvidia
    ? nvidia.split(/\r?\n/).flatMap((line) => {
        const [, name, memory] = /^(.*),\s*(\d+)\s*$/.exec(line) ?? [];
        return name ? [{ name, vramMiB: Number(memory) }] : [];
      })
    : [];
  const windows = platform() === 'win32';
  const diagnosed = windows ? await windowsGraphics() : [];
  const supplemental = windows
    ? diagnosed.length
      ? ''
      : await command('powershell.exe', [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name }',
        ])
    : await command('lspci', []);
  const names =
    platform() === 'win32'
      ? supplemental.split(/\r?\n/)
      : supplemental
          .split(/\r?\n/)
          .filter((line) =>
            /VGA compatible controller|3D controller|Display controller/i.test(
              line,
            ),
          )
          .map((line) => line.replace(/^.*?controller:\s*/i, ''));
  const other = [
    ...diagnosed,
    ...names.filter(Boolean).map((name) => ({ name, vramMiB: null })),
  ];
  const gpus = [
    ...cuda,
    ...other.filter(({ name }) => !cuda.some((gpu) => name.includes(gpu.name))),
  ];
  return {
    cpu: processors[0]?.model ?? 'Не определён',
    logicalCores: processors.length,
    ramGiB,
    gpus,
    models: recommend(
      ramGiB,
      Math.max(0, ...cuda.map((gpu) => gpu.vramMiB ?? 0)),
    ),
  };
}
