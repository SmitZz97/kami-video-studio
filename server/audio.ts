import { duration, FPS, type Project } from '../src/project';
import { locateAsset } from './assets';
import { ffmpeg } from './process';

export async function mixAudio(project: Project, out: string) {
  const seconds = (duration(project) / FPS).toFixed(9);
  const { voice, music, effects } = project.assets;
  const args: string[] = [];
  const filters: string[] = [];
  const stereo = 'aformat=sample_rates=48000:channel_layouts=stereo';
  if (voice) {
    args.push('-i', await locateAsset(voice));
    filters.push(
      `[0:a]${stereo},acompressor=threshold=0.09:ratio=4:attack=3:release=100,volume=${project.mix.voice},apad,atrim=duration=${seconds}[v]`,
    );
  }
  if (music) {
    args.push('-stream_loop', '-1', '-i', await locateAsset(music));
    filters.push(
      `[${voice ? 1 : 0}:a]${stereo},volume=${project.mix.music},atrim=duration=${seconds},afade=t=out:st=${Math.max(0, Number(seconds) - 0.45)}:d=0.45[m]`,
    );
  }
  if (effects) {
    args.push('-i', await locateAsset(effects));
    filters.push(
      `[${Number(Boolean(voice)) + Number(Boolean(music))}:a]${stereo},volume=${project.mix.effects},apad,atrim=duration=${seconds}[fx]`,
    );
  }
  if (!voice && !music && !effects) {
    await ffmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=48000:cl=stereo',
      '-t',
      seconds,
      out,
    ]);
    return;
  }
  let source = voice ? '[v]' : music ? '[m]' : '[fx]';
  if (voice && music) {
    filters.push(
      '[v]asplit=2[sc][spoken]',
      '[m][sc]sidechaincompress=threshold=0.015:ratio=7:attack=18:release=250[ducked]',
      '[spoken][ducked]amix=inputs=2:normalize=0[mix]',
    );
    source = '[mix]';
  }
  if (effects && (voice || music)) {
    filters.push(source + '[fx]amix=inputs=2:normalize=0:duration=first[full]');
    source = '[full]';
  }
  const target = 'loudnorm=I=-14:TP=-1.7:LRA=7';
  const graph = filters.length ? filters.join(';') + ';' : '';
  const measure = await ffmpeg([
    ...args,
    '-filter_complex',
    graph + source + target + ':print_format=json[a]',
    '-map',
    '[a]',
    '-f',
    'null',
    '-',
  ]);
  const stats = JSON.parse(
    measure.stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? '{}',
  );
  const finite = [
    'input_i',
    'input_tp',
    'input_lra',
    'input_thresh',
    'target_offset',
  ].every((key) => Number.isFinite(Number(stats[key])));
  const norm = finite
    ? `${target}:measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:offset=${stats.target_offset}:linear=true`
    : target;
  await ffmpeg([
    '-y',
    ...args,
    '-filter_complex',
    graph + source + norm + '[a]',
    '-map',
    '[a]',
    '-ar',
    '48000',
    '-c:a',
    'pcm_s24le',
    '-t',
    seconds,
    out,
  ]);
}
