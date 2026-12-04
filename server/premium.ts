import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { duration, FPS, type Project } from '../src/project';
import { commercialIssues, incomingOverlap } from '../src/premium';
import { demoDir, locateAsset } from './assets';
import { ffmpeg, ffprobe } from './process';

async function probe(name: string) {
  const { stdout } = await ffprobe([
    '-show_streams',
    '-show_format',
    '-of',
    'json',
    await locateAsset(name),
  ]);
  const data: {
    streams: {
      codec_type: string;
      codec_name: string;
      duration?: string;
      pix_fmt?: string;
      width?: number;
      height?: number;
      disposition?: { attached_pic?: number };
    }[];
    format: { duration?: string };
  } = JSON.parse(stdout);
  return data;
}

export async function assertCommercialReady(project: Project) {
  if (project.demo) return;
  const issues = commercialIssues(project);
  if (issues.length) throw new Error(issues.join('. '));
  const { logo, bottle, voice, music, effects } = project.assets;
  const stills = project.scenes
    .filter((scene) => scene.media === 'image')
    .map((scene) => scene.background);
  const layered =
    project.premiumMode === 'lite' &&
    project.scenes.some((scene) => scene.productLayer);
  for (const file of new Set([logo, bottle, ...stills])) {
    if (!file) continue;
    const { streams } = await probe(file);
    if (
      !streams.some(
        (s) =>
          s.codec_type === 'video' &&
          ['png', 'mjpeg', 'webp'].includes(s.codec_name),
      )
    ) {
      throw new Error('Проверьте формат растрового изображения: ' + file);
    }
    if (
      file === bottle &&
      layered &&
      !streams.some(
        (s) =>
          s.codec_name === 'png' &&
          /^(rgba|bgra|argb|abgr|ya|pal8)/.test(s.pix_fmt ?? ''),
      )
    ) {
      throw new Error(
        'Для отдельного слоя флакона требуется PNG с альфа-каналом',
      );
    }
  }
  async function fingerprint(file: string) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest('hex');
  }
  const demoVoice = await fingerprint(join(demoDir, 'demo-voice.wav'));
  if ((await fingerprint(await locateAsset(voice!))) === demoVoice) {
    throw new Error(
      'Встроенная озвучка eSpeak запрещена в коммерческом режиме',
    );
  }
  for (const file of [voice, music, effects]) {
    if (!file) continue;
    const { streams } = await probe(file);
    if (!streams.some((s) => s.codec_type === 'audio'))
      throw new Error(`Нет звуковой дорожки: ${file}`);
    if (file === voice || file === music) {
      const { stderr } = await ffmpeg([
        '-i',
        await locateAsset(file),
        '-t',
        String(duration(project) / FPS),
        '-vn',
        '-af',
        'volumedetect',
        '-f',
        'null',
        '-',
      ]);
      const peak = Number(stderr.match(/max_volume:\s*(-?[\d.]+) dB/)?.[1]);
      if (!Number.isFinite(peak) || peak <= -60)
        throw new Error(`Нет слышимого сигнала в пределах ролика: ${file}`);
    }
  }
  for (const [index, scene] of project.scenes.entries()) {
    if (scene.media === 'image') continue;
    const { streams, format } = await probe(scene.background!);
    const video = streams.find(
      (s) => s.codec_type === 'video' && !s.disposition?.attached_pic,
    );
    const compatible =
      video &&
      ((scene.background!.endsWith('.mp4') && video.codec_name === 'h264') ||
        (scene.background!.endsWith('.webm') &&
          ['vp8', 'vp9'].includes(video.codec_name)));
    if (!compatible)
      throw new Error(
        `Сцена ${index + 1}: требуется MP4/H.264 или WebM/VP8–VP9`,
      );
    const tail =
      index + 1 < project.scenes.length
        ? incomingOverlap(project.scenes, index + 1)
        : 0;
    const available = Number(video.duration ?? format.duration);
    const required = (scene.trim + scene.frames + tail) / FPS;
    if (!Number.isFinite(available) || available + 0.001 < required) {
      throw new Error(
        `Сцена ${index + 1}: нужно ${required.toFixed(2)} с видео с учётом обрезки и перехода`,
      );
    }
  }
}
