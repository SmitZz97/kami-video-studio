/** Implement submit and status in a provider plug-in. Resolve approved output to a local asset before use. */
export interface VideoGenerator {
  readonly provider: string;
  submit(
    request: {
      prompt: string;
      seconds: number;
      aspectRatio: '9:16';
      referencePath?: string;
    },
    signal?: AbortSignal,
  ): Promise<string>;
  status(
    jobId: string,
    signal?: AbortSignal,
  ): Promise<
    | { state: 'queued' | 'running' }
    | { state: 'ready'; url: string }
    | { state: 'failed'; message: string }
  >;
}

export class VideoGenerators {
  private readonly providers = new Map<string, VideoGenerator>();
  register(adapter: VideoGenerator) {
    if (this.providers.has(adapter.provider))
      throw new Error(`Адаптер уже зарегистрирован: ${adapter.provider}`);
    this.providers.set(adapter.provider, adapter);
  }
  get(provider: string) {
    const adapter = this.providers.get(provider);
    if (!adapter) throw new Error(`Адаптер не настроен: ${provider}`);
    return adapter;
  }
}
