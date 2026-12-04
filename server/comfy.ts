import { z } from 'zod';

const workflowSchema = z.record(
  z.string().regex(/^\d+$/),
  z
    .object({
      class_type: z.string(),
      inputs: z.record(z.string(), z.unknown()),
    })
    .passthrough(),
);

const localWanNodes = new Set([
  'LoadImage',
  'UNETLoader',
  'CLIPLoader',
  'VAELoader',
  'CLIPTextEncode',
  'CLIPVisionLoader',
  'CLIPVisionEncode',
  'EmptyHunyuanLatentVideo',
  'WanImageToVideo',
  'Wan22ImageToVideoLatent',
  'ModelSamplingSD3',
  'KSampler',
  'KSamplerAdvanced',
  'VAEDecode',
  'VAEDecodeTiled',
  'CreateVideo',
  'SaveVideo',
  'SaveAnimatedWEBP',
  'SaveAnimatedPNG',
]);

export function parseWanWorkflow(input: unknown) {
  const workflow = workflowSchema.parse(input);
  if (!Object.keys(workflow).length)
    throw new Error('Рабочий процесс ComfyUI пуст');
  for (const { class_type } of Object.values(workflow)) {
    if (!localWanNodes.has(class_type))
      throw new Error(
        `Узел ComfyUI не входит в локальный список Wan: ${class_type}`,
      );
  }
  return workflow;
}

export class ComfyWan {
  private readonly base: string;
  constructor(port = 8188) {
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error('Недопустимый порт ComfyUI');
    this.base = `http://127.0.0.1:${port}`;
  }
  private async request(path: string, init?: RequestInit) {
    const response = await fetch(this.base + path, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      throw new Error(
        `ComfyUI HTTP ${response.status}: ${(await response.text()).slice(0, 1000)}`,
      );
    return response.json();
  }
  async submit(input: unknown) {
    const prompt = parseWanWorkflow(input);
    const response = await this.request('/prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    return z.object({ prompt_id: z.uuid() }).parse(response).prompt_id;
  }
  async status(id: string) {
    return this.request('/history/' + z.uuid().parse(id));
  }
}
