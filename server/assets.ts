import { access, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Project } from '../src/project';

export const demoDir = resolve('public/assets');
export const dataDir = resolve(process.env.KAMI_DATA_DIR || 'data');
export const uploadDir = join(dataDir, 'uploads');
export const exportsDir = join(dataDir, 'exports');
export async function initStorage() {
  await Promise.all([
    mkdir(uploadDir, { recursive: true }),
    mkdir(exportsDir, { recursive: true }),
  ]);
}
export async function locateAsset(name: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(name))
    throw new Error('Недопустимое имя файла');
  for (const dir of [uploadDir, demoDir]) {
    const file = join(dir, name);
    try {
      await access(file);
      return file;
    } catch {}
  }
  throw new Error(`Материал не найден: ${name}`);
}
export async function checkAssets(project: Project) {
  const files = [
    ...Object.values(project.assets),
    ...project.scenes.map((scene) => scene.background),
  ];
  await Promise.all(
    files.filter((name): name is string => Boolean(name)).map(locateAsset),
  );
}
