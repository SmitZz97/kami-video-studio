import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as pause } from 'node:timers/promises';
import demo from '../projects/demo.json';
import { projectSchema } from '../src/project';
import { sceneRevision, voiceRevision } from '../src/premium';
import { ffmpeg } from '../server/process';

const scratch = await mkdtemp(join(tmpdir(), 'kami-premium-smoke-'));
process.env.KAMI_DATA_DIR = scratch;
const { start } = await import('../server/http');
const server = await start(0);
const address = server.address();
assert.ok(address && typeof address !== 'string');
const base = `http://127.0.0.1:${address.port}`;
async function http(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set('Connection', 'close');
  try {
    return await fetch(base + path, { ...init, headers });
  } catch (cause) {
    throw new Error(`Smoke request failed: ${init?.method || 'GET'} ${path}`, {
      cause,
    });
  }
}
const renderRequest = (project: unknown) =>
  http('/api/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project),
  });
try {
  const diagnosed = await (await http('/api/hardware')).json();
  assert.ok(
    diagnosed.logicalCores && diagnosed.ramGiB && diagnosed.models.video,
  );
  const lite = process.env.KAMI_SMOKE_LITE === '1';
  const project = projectSchema.parse({
    ...demo,
    demo: false,
    premiumMode: lite ? 'lite' : 'video',
    assets: {},
    scenes: [
      { kind: 'reveal', frames: 30, cue: [2, 27], text: 'Тест сборки' },
      { kind: 'end', frames: 30, cue: [2, 27], text: 'Тест финала' },
    ],
  });
  const blocked = await renderRequest(project);
  assert.equal(blocked.status, 400);
  assert.match((await blocked.json()).error, /видеоклип|растровый кадр/);

  // Disposable decoder fixtures only. They are never included in the project or exported as a demo.
  const fixtures = {
    'one.mp4': [
      'color=c=0x845962:s=360x640:r=30:d=1.5',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
    ],
    'two.mp4': [
      'color=c=0x216b9b:s=360x640:r=30:d=1.5',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
    ],
    ...(lite
      ? {
          'one.png': [
            'color=c=0x845962:s=360x640',
            '-frames:v',
            '1',
            '-threads',
            '1',
          ],
          'two.png': [
            'color=c=0x216b9b:s=360x640',
            '-frames:v',
            '1',
            '-threads',
            '1',
          ],
          'bottle.png': [
            'color=c=white@0.6:s=24x64,format=rgba',
            '-frames:v',
            '1',
            '-threads',
            '1',
          ],
        }
      : {}),
    'logo.png': [
      'color=c=0xeeeeee:s=120x48',
      '-frames:v',
      '1',
      '-threads',
      '1',
    ],
    'voice.wav': ['sine=f=170:d=2', '-c:a', 'pcm_s16le'],
    'music.wav': ['sine=f=310:d=2', '-c:a', 'pcm_s16le'],
    'effects.wav': ['sine=f=670:d=0.3', '-c:a', 'pcm_s16le'],
  };
  const names: Record<string, string> = {};
  for (const [name, [source, ...options]] of Object.entries(fixtures)) {
    const file = join(scratch, name);
    await ffmpeg(['-y', '-f', 'lavfi', '-i', source, ...options, file]);
    const upload = new FormData();
    upload.append(
      'file',
      new Blob([new Uint8Array(await readFile(file))]),
      name,
    );
    const response = await http('/api/assets', {
      method: 'POST',
      body: upload,
    });
    const detail = await response.json();
    assert.ok(response.ok, JSON.stringify(detail));
    names[name] = detail.name;
    project.licenses[detail.name] = {
      terms: 'Тестовый материал',
      evidence: 'Временный локальный источник',
    };
  }
  project.assets = {
    logo: names['logo.png'],
    voice: names['voice.wav'],
    music: names['music.wav'],
    effects: names['effects.wav'],
  };
  if (lite) {
    project.assets.bottle = names['bottle.png'];
    project.productPhotoConfirmed = true;
  }
  project.voiceSource = 'recording';
  project.voiceApproval = voiceRevision(project);
  project.rightsConfirmed = true;
  project.scenes.forEach((scene, index) => {
    Object.assign(scene, {
      background:
        names[(index === 0 ? 'one' : 'two') + (lite ? '.png' : '.mp4')],
      media: lite ? 'image' : 'video',
      trim: lite ? 0 : 2,
      productLayer: lite && index === 0,
      reflection: lite && index === 0,
    });
    scene.approval = sceneRevision(scene, project);
  });
  const stale = structuredClone(project);
  stale.scenes[0].trim++;
  assert.equal((await renderRequest(stale)).status, 400);
  const started = await renderRequest(project);
  const first = await started.json();
  assert.equal(started.status, 202, JSON.stringify(first));
  for (let tries = 0; tries < 180; tries++) {
    const job = await (await http('/api/render/' + first.id)).json();
    if (job.state === 'running') {
      await pause(1000);
      continue;
    }
    assert.equal(job.state, 'done', job.error);
    assert.deepEqual(
      [job.report.frames, job.report.seconds, job.report.audio.targetMet],
      [60, 2, true],
    );
    const response = await http('/api/render/' + first.id + '/mp4');
    assert.ok(response.ok);
    const exported = join(scratch, 'checked.mp4');
    await writeFile(exported, new Uint8Array(await response.arrayBuffer()));
    // Decode the outgoing clip, the overlap and the incoming clip at a position outside the typography.
    const { stdout } = await ffmpeg([
      '-i',
      exported,
      '-vf',
      "select='eq(n,28)+eq(n,33)+eq(n,39)',crop=32:32:100:180,scale=1:1,format=rgb24",
      '-fps_mode',
      'passthrough',
      '-f',
      'framemd5',
      '-',
    ]);
    const checksums = stdout
      .split('\n')
      .filter((line) => /^0,/.test(line))
      .map((line) => line.split(',').at(-1)?.trim());
    assert.equal(
      new Set(checksums).size,
      3,
      'Outgoing, transition and incoming frames must differ',
    );
    console.log(
      `Premium ${lite ? 'Lite' : 'Video'} HTTP render passed: gate, uploads, transition, three-track audio and MP4 QA.`,
    );
    process.exitCode = 0;
    break;
  }
  assert.equal(process.exitCode, 0, 'Render timed out');
} finally {
  server.close();
  await rm(scratch, { recursive: true, force: true });
}
