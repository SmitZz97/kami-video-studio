import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import demo from '../projects/demo.json';
import { projectSchema } from '../src/project';
import { start } from '../server/http';
import { render } from '../server/render';

const out = resolve(
  process.argv[2] || 'data/exports/LV_Imagination_KAMI_15s.mp4',
);
await mkdir(dirname(out), { recursive: true });
const server = await start(0);
try {
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Не удалось запустить сервер материалов');
  let last = -10;
  const report = await render(
    projectSchema.parse(demo),
    `http://127.0.0.1:${address.port}/assets/`,
    out,
    (p) => {
      if (p >= last + 10 || p === 100) {
        console.log(`Рендер: ${p}%`);
        last = p;
      }
    },
  );
  await writeFile(
    out.replace(/\.mp4$/i, '') + '.qc.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(out, report);
} finally {
  server.close();
}
