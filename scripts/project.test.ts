import { test } from 'node:test';
import assert from 'node:assert/strict';
import demo from '../projects/demo.json';
import { duration, projectSchema, timeline } from '../src/project';
import { VideoGenerators } from '../server/adapters';

test('Demo has 450 frames and five contiguous scene windows', () => {
  const project = projectSchema.parse(demo);
  assert.equal(duration(project), 450);
  assert.deepEqual(
    timeline(project).map((s) => [s.start, s.end]),
    [
      [0, 90],
      [90, 180],
      [180, 270],
      [270, 360],
      [360, 450],
    ],
  );
});
test('Rejects invalid subtitle windows and unsafe asset names', () => {
  const project = projectSchema.parse(demo);
  project.scenes[0].cue = [90, 91];
  assert.equal(projectSchema.safeParse(project).success, false);
  assert.equal(
    projectSchema.safeParse({ ...demo, assets: { bottle: '../secret.png' } })
      .success,
    false,
  );
});
test('Demo assets require visible demo marking', () => {
  assert.equal(
    projectSchema.safeParse({ ...demo, demo: false }).success,
    false,
  );
  assert.equal(
    projectSchema.safeParse({
      ...demo,
      demo: false,
      assets: {},
      scenes: demo.scenes.slice(0, 1),
    }).success,
    true,
  );
});
test('Supports replacing a provider without depending on provider APIs', async () => {
  const registry = new VideoGenerators();
  assert.throws(() => registry.get('kling'));
  const fake = {
    provider: 'kling',
    submit: async () => '123',
    status: async () => ({ state: 'queued' }) as const,
  };
  registry.register(fake);
  assert.equal(
    await registry
      .get('kling')
      .submit({ prompt: 'Blue reflection', seconds: 3, aspectRatio: '9:16' }),
    '123',
  );
  assert.throws(() => registry.register(fake));
});
