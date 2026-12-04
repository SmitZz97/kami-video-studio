import { createHmac, randomUUID } from 'node:crypto';

// This module only prepares requests. The zero-budget runtime has no cloud transport.
export type ProviderRequest = {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: Record<string, unknown>;
};
type VideoInput = { prompt: string; image: string; seconds: 5 | 10 };

export class KlingAdapter {
  constructor(
    private readonly accessKey: string,
    private readonly secret: string,
  ) {}
  private headers() {
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const token = [
      encode({ alg: 'HS256', typ: 'JWT' }),
      encode({
        iss: this.accessKey,
        exp: now + 300,
        nbf: now - 5,
        jti: randomUUID(),
      }),
    ].join('.');
    return {
      Authorization: `Bearer ${token}.${createHmac('sha256', this.secret).update(token).digest('base64url')}`,
      'Content-Type': 'application/json',
    };
  }
  submit(
    { prompt, image, seconds }: VideoInput,
    model: string,
  ): ProviderRequest {
    return {
      url: 'https://api-singapore.klingai.com/v1/videos/image2video',
      method: 'POST',
      headers: this.headers(),
      body: {
        model_name: model,
        prompt,
        image,
        duration: String(seconds),
        mode: 'pro',
      },
    };
  }
  status(id: string): ProviderRequest {
    return {
      url:
        'https://api-singapore.klingai.com/v1/videos/image2video/' +
        encodeURIComponent(id),
      method: 'GET',
      headers: this.headers(),
    };
  }
}

export class RunwayAdapter {
  constructor(private readonly token: string) {}
  private headers() {
    return {
      Authorization: 'Bearer ' + this.token,
      'X-Runway-Version': '2024-11-06',
      'Content-Type': 'application/json',
    };
  }
  submit(
    { prompt, image, seconds }: VideoInput,
    model = 'gen4_turbo',
  ): ProviderRequest {
    return {
      url: 'https://api.dev.runwayml.com/v1/image_to_video',
      method: 'POST',
      headers: this.headers(),
      body: {
        model,
        promptText: prompt,
        promptImage: image,
        duration: seconds,
        ratio: '720:1280',
      },
    };
  }
  status(id: string): ProviderRequest {
    return {
      url: 'https://api.dev.runwayml.com/v1/tasks/' + encodeURIComponent(id),
      method: 'GET',
      headers: this.headers(),
    };
  }
}

export class ElevenLabsAdapter {
  constructor(private readonly token: string) {}
  synthesize(
    text: string,
    voiceId: string,
    model = 'eleven_multilingual_v2',
  ): ProviderRequest {
    return {
      url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      method: 'POST',
      headers: {
        'xi-api-key': this.token,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: { text, model_id: model },
    };
  }
}
