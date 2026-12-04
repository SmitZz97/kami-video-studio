import { FPS, WIDTH, HEIGHT } from '../src/project';
import { ffmpeg, ffprobe } from './process';

export async function quality(file: string, frames: number) {
  const { stdout } = await ffprobe([
    '-count_frames',
    '-show_streams',
    '-show_format',
    '-of',
    'json',
    file,
  ]);
  const probe = JSON.parse(stdout);
  const video = probe.streams.find(
    (s: { codec_type: string }) => s.codec_type === 'video',
  );
  const audio = probe.streams.find(
    (s: { codec_type: string }) => s.codec_type === 'audio',
  );
  const seconds = frames / FPS;
  const [num, den] = (video?.avg_frame_rate || '0/1').split('/').map(Number);
  const checks = {
    mp4: String(probe.format.format_name).split(',').includes('mp4'),
    duration:
      Math.abs(Number(probe.format.duration) - seconds) < 0.001 &&
      Math.abs(Number(video?.duration) - seconds) < 0.001,
    dimensions: video?.width === WIDTH && video?.height === HEIGHT,
    fps: num / den === FPS,
    frames: Number(video?.nb_read_frames) === frames,
    codecs: video?.codec_name === 'h264' && audio?.codec_name === 'aac',
  };
  const { stderr } = await ffmpeg([
    '-v',
    'info',
    '-xerror',
    '-i',
    file,
    '-vf',
    'blackdetect=d=0.016:pix_th=0.018:pic_th=0.99',
    '-af',
    'ebur128=peak=true',
    '-f',
    'null',
    '-',
  ]);
  const black = [
    ...stderr.matchAll(/black_start:\S+ black_end:\S+ black_duration:\S+/g),
  ].map((m) => m[0]);
  const integrated = Number(
    stderr
      .match(/Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/g)
      ?.at(-1)
      ?.match(/(-?[\d.]+) LUFS/)?.[1],
  );
  const peak = Number(
    stderr
      .match(/True peak:\s+Peak:\s+(-?[\d.]+) dBFS/g)
      ?.at(-1)
      ?.match(/(-?[\d.]+) dBFS/)?.[1],
  );
  return {
    passed: Object.values(checks).every(Boolean) && black.length === 0,
    checks,
    decoded: true,
    black,
    seconds: Number(probe.format.duration),
    frames: Number(video?.nb_read_frames),
    width: video?.width,
    height: video?.height,
    fps: num / den,
    audio: {
      codec: audio?.codec_name,
      lufs: Number.isFinite(integrated) ? integrated : null,
      truePeakDbtp: Number.isFinite(peak) ? peak : null,
      targetMet: Math.abs(integrated + 14) <= 1 && peak <= -1,
    },
  };
}
