import { readFile, stat } from 'node:fs/promises';
import { ComfyWan } from '../server/comfy';

const [action, parameter] = process.argv.slice(2);
if (!parameter || !['submit', 'status'].includes(action)) {
  throw new Error(
    'Использование: npm run wan -- submit workflow_api.json | status PROMPT_ID',
  );
}
const comfy = new ComfyWan(Number(process.env.KAMI_COMFY_PORT ?? 8188));
if (action === 'submit') {
  if ((await stat(parameter)).size > 1024 * 1024)
    throw new Error('Допустимый размер workflow — 1 МиБ');
  console.log(
    await comfy.submit(JSON.parse(await readFile(parameter, 'utf8'))),
  );
} else {
  console.log(JSON.stringify(await comfy.status(parameter), null, 2));
}
