import assert from 'node:assert/strict';
import { test } from 'node:test';
import demo from '../projects/demo.json';
import lite from '../projects/lv-imagination-premium-lite.json';
import { duration, projectSchema } from '../src/project';
import {
  commercialIssues,
  incomingOverlap,
  sceneApproved,
  sceneRevision,
  voiceRevision,
} from '../src/premium';
import { recommend } from '../server/hardware';
import { parseWanWorkflow } from '../server/comfy';
import {
  KlingAdapter,
  RunwayAdapter,
  ElevenLabsAdapter,
} from '../server/provider-contracts';

test('commercial project requires usable materials, rights and two kinds of approval', () => {
  const project = projectSchema.parse({
    ...demo,
    demo: false,
    assets: {},
    scenes: [{ ...demo.scenes.at(-1)! }],
  });
  assert.match(
    commercialIssues(project).join(' '),
    /логотип.*озвучку.*музыкальную.*видеоклип/,
  );
  project.assets = { logo: 'logo.png', voice: 'voice.wav', music: 'music.wav' };
  project.voiceSource = 'recording';
  project.rightsConfirmed = true;
  const scene = project.scenes[0];
  Object.assign(scene, { background: 'scene.mp4', media: 'video' });
  scene.approval = sceneRevision(scene, project);
  project.voiceApproval = voiceRevision(project);
  for (const name of ['logo.png', 'voice.wav', 'music.wav', 'scene.mp4']) {
    project.licenses[name] = {
      terms: 'Собственная работа',
      evidence: 'Документ A.001',
    };
  }
  assert.deepEqual(commercialIssues(project), []);
  project.licenses['music.wav'].terms = 'CC BY-NC 4.0';
  assert.match(commercialIssues(project).join(' '), /не разрешает/);
  scene.grade.contrast = 1.1;
  assert.equal(sceneApproved(scene, project), false);
  scene.text = 'Другая реплика';
  assert.match(commercialIssues(project).join(' '), /утвердите озвучку/);
});

test('crossfade uses at most one-third of incoming scene and keeps timeline duration', () => {
  const project = projectSchema.parse(demo);
  const scenes = project.scenes.slice(0, 2).map((scene) => ({
    ...scene,
    background: 'clip.mp4',
    media: 'video' as const,
  }));
  scenes[1].frames = 15;
  assert.equal(incomingOverlap(scenes, 0), 0);
  assert.equal(incomingOverlap(scenes, 1), 5);
});

test('local recommendations distinguish video memory from system RAM and reject cloud workflow nodes', () => {
  assert.match(recommend(32, 0).video, /Ручной импорт/);
  assert.match(recommend(32, 24576).video, /Wan2.2-TI2V-5B/);
  assert.match(recommend(16, 12288).video, /Wan2.1-T2V-1.3B/);
  assert.throws(
    () =>
      parseWanWorkflow({
        '1': { class_type: 'KlingImageToVideoNode', inputs: {} },
      }),
    /локальный список/,
  );
  assert.ok(
    parseWanWorkflow({
      '1': { class_type: 'Wan22ImageToVideoLatent', inputs: {} },
    }),
  );
});

test('external adapter contracts can be prepared offline without transport', () => {
  const input = {
    prompt: 'test',
    image: 'data:image/png;base64,test',
    seconds: 5 as const,
  };
  const runway = new RunwayAdapter('dummy').submit(input);
  assert.equal(runway.headers['X-Runway-Version'], '2024-11-06');
  assert.equal(runway.body?.ratio, '720:1280');
  const kling = new KlingAdapter('dummy', 'dummy').submit(input, 'kling-v2-1');
  assert.equal(kling.body?.duration, '5');
  assert.equal(kling.headers.Authorization.split('.').length, 3);
  assert.equal(
    new ElevenLabsAdapter('dummy').synthesize('test', 'demo').body?.model_id,
    'eleven_multilingual_v2',
  );
});

test('Imagination Lite template is 450 frames and stays blocked until real assets are supplied', () => {
  const project = projectSchema.parse(lite);
  assert.equal(duration(project), 450);
  assert.equal(project.premiumMode, 'lite');
  assert.match(
    commercialIssues(project).join(' '),
    /подлинного флакона.*растровый кадр/,
  );
  const scene = project.scenes[0];
  scene.background = 'photo.png';
  scene.media = 'image';
  scene.productLayer = true;
  scene.approval = sceneRevision(scene, project);
  assert.equal(sceneApproved(scene, project), true);
  project.assets.bottle = 'product.png';
  assert.equal(sceneApproved(scene, project), false);
});
