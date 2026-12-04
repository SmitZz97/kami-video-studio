import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import demo from '../projects/demo.json';
import { FPS, projectSchema, timeline } from '../src/project';

test('Every demo narration sample above −50 dBFS is inside its caption window', async () => {
  const wav = await readFile('public/assets/demo-voice.wav');
  const sampleRate = wav.readUInt32LE(24);
  assert.equal(sampleRate, 48000);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  const cues = timeline(projectSchema.parse(demo)).map((s) =>
    s.cue.map((frame) => ((s.start + frame) * sampleRate) / FPS),
  );
  const hits = cues.map(() => 0);
  const samples = (wav.length - 44) / 2;
  assert.equal(samples, sampleRate * 15);
  for (let i = 0; i < samples; i++) {
    if (Math.abs(wav.readInt16LE(44 + i * 2)) < 104) continue;
    const index = cues.findIndex(([start, end]) => i >= start && i < end);
    assert.notEqual(
      index,
      -1,
      `Speech at ${i / sampleRate} s is outside the captions`,
    );
    hits[index]++;
  }
  assert.ok(hits.every((n) => n > 500));
});
