import { z } from 'zod';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
const asset = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/);
const scene = z
  .object({
    kind: z.enum(['reveal', 'mirror', 'notes', 'close', 'end']),
    frames: z.number().int().min(15).max(1800),
    text: z.string().max(120),
    cue: z.tuple([z.number().int().nonnegative(), z.number().int().positive()]),
    background: asset.optional(),
    media: z.enum(['image', 'video']).optional(),
    trim: z.number().int().min(0).max(108000).default(0),
    transition: z.number().int().min(0).max(24).default(8),
    grade: z
      .object({
        exposure: z.number().min(-1).max(1),
        contrast: z.number().min(0.75).max(1.35),
        saturation: z.number().min(0).max(1.5),
      })
      .default({ exposure: 0, contrast: 1, saturation: 1 }),
    camera: z.enum(['push', 'pull', 'slide', 'still']).default('push'),
    light: z.boolean().default(false),
    productLayer: z.boolean().default(false),
    reflection: z.boolean().default(false),
    approval: z.string().max(1500).optional(),
  })
  .refine(
    ({ cue, frames }) => cue[0] < cue[1] && cue[1] <= frames,
    'Субтитры должны помещаться в сцене',
  )
  .refine(
    ({ background, media }) => Boolean(background) === Boolean(media),
    'Укажите тип фонового материала',
  );

export const projectSchema = z
  .object({
    version: z.literal(1),
    title: z.string().trim().min(1).max(72),
    demo: z.boolean(),
    premiumMode: z.enum(['video', 'lite']).default('video'),
    productPhotoConfirmed: z.boolean().default(false),
    subtitles: z.boolean(),
    telegram: z.string().max(32),
    brand: z.string().trim().min(1).max(38).default('KAMI PARFUM'),
    cta: z.string().trim().min(1).max(54).default('Доступен к заказу'),
    credit: z.string().max(72).default('Ролик магазина KAMI PARFUM'),
    assets: z.object({
      bottle: asset.optional(),
      logo: asset.optional(),
      voice: asset.optional(),
      music: asset.optional(),
      effects: asset.optional(),
    }),
    voiceSource: z.enum(['recording', 'silero-cis', 'elevenlabs']).optional(),
    voiceApproval: z.string().max(17000).optional(),
    licenses: z
      .record(
        asset,
        z.object({
          terms: z.string().trim().max(150),
          evidence: z.string().trim().max(300),
        }),
      )
      .default({}),
    rightsConfirmed: z.boolean().default(false),
    mix: z
      .object({
        voice: z.number().min(0).max(1),
        music: z.number().min(0).max(1),
        effects: z.number().min(0).max(1),
      })
      .default({ voice: 1, music: 0.55, effects: 0.65 }),
    scenes: z.array(scene).min(1).max(20),
  })
  .superRefine((project, ctx) => {
    if (
      !project.demo &&
      [
        ...Object.values(project.assets),
        ...project.scenes.map((s) => s.background),
      ].some((s) => s?.startsWith('demo-'))
    ) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Для отключения маркировки замените демонстрационные материалы',
      });
    }
  });
export type Project = z.infer<typeof projectSchema>;
export type Scene = Project['scenes'][number];
export type VideoProps = {
  project: Project;
  assetBase: string;
  audio?: boolean;
};

export function timeline(project: Project) {
  let start = 0;
  return project.scenes.map((scene) => {
    const entry = { ...scene, start, end: start + scene.frames };
    start = entry.end;
    return entry;
  });
}
export const duration = (project: Project) => timeline(project).at(-1)!.end;
export const assetUrl = (base: string, file: string) =>
  base + encodeURIComponent(file);
