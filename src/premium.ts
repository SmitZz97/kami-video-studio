import type { Project, Scene } from './project';

type ReviewProject = Pick<
  Project,
  | 'premiumMode'
  | 'assets'
  | 'title'
  | 'cta'
  | 'telegram'
  | 'credit'
  | 'subtitles'
>;

export function sceneRevision(scene: Scene, project?: ReviewProject) {
  const {
    background,
    media,
    frames,
    trim,
    transition,
    grade,
    kind,
    cue,
    text,
  } = scene;
  return JSON.stringify([
    background,
    media,
    frames,
    trim,
    transition,
    grade.exposure,
    grade.contrast,
    grade.saturation,
    kind,
    cue,
    text,
    project?.premiumMode ?? 'video',
    scene.camera,
    scene.light,
    scene.productLayer,
    scene.reflection,
    scene.productLayer ? project?.assets.bottle : undefined,
    project?.subtitles,
    scene.kind === 'end' && project
      ? [
          project.assets.logo,
          project.title,
          project.cta,
          project.telegram,
          project.credit,
        ]
      : undefined,
  ]);
}

export function hasSceneMedia(
  scene: Scene,
  project: Pick<Project, 'premiumMode'>,
) {
  return Boolean(
    scene.background &&
      (scene.media === 'video' ||
        (project.premiumMode === 'lite' &&
          scene.media === 'image' &&
          /\.(png|jpe?g|webp)$/i.test(scene.background))),
  );
}

export function sceneApproved(scene: Scene, project?: ReviewProject) {
  return (
    hasSceneMedia(scene, project ?? { premiumMode: 'video' }) &&
    scene.approval === sceneRevision(scene, project)
  );
}

export function voiceRevision(project: Project) {
  return JSON.stringify([
    project.assets.voice,
    project.voiceSource,
    project.mix.voice,
    project.scenes.map(({ frames, cue, text }) => [frames, cue, text]),
  ]);
}

export function commercialIssues(project: Project) {
  if (project.demo) return [];
  const issues: string[] = [];
  const { logo, voice, music, bottle } = project.assets;
  const raster = /\.(png|jpe?g|webp)$/i;
  if (!logo || !raster.test(logo))
    issues.push('Загрузите оригинальный растровый логотип');
  if (
    project.premiumMode === 'lite' &&
    (!bottle || !project.productPhotoConfirmed)
  ) {
    issues.push(
      'Premium Lite: загрузите и подтвердите фотографию подлинного флакона',
    );
  }
  if (bottle && !raster.test(bottle))
    issues.push('Фото флакона должно быть растровым');
  if (!voice || !project.voiceSource || project.mix.voice === 0) {
    issues.push('Загрузите озвучку, укажите её источник и включите дорожку');
  }
  if (voice && project.voiceApproval !== voiceRevision(project))
    issues.push('Прослушайте и утвердите озвучку');
  const materialNames = new Set([
    ...Object.values(project.assets),
    ...project.scenes.map((s) => s.background),
  ]);
  for (const name of materialNames) {
    if (
      name &&
      (!project.licenses[name]?.terms.trim() ||
        !project.licenses[name]?.evidence.trim())
    ) {
      issues.push(`Укажите лицензию и подтверждение для файла ${name}`);
    } else if (
      name &&
      /(?:\bCC[ -]+BY[ -]+(?:NC|ND)|non[ -]?commercial|без права коммерческого|только некоммерческое)/i.test(
        project.licenses[name].terms,
      )
    ) {
      issues.push(
        `Указанная лицензия не разрешает этот коммерческий монтаж: ${name}`,
      );
    }
  }
  if (!music || project.mix.music === 0)
    issues.push('Загрузите и включите музыкальную дорожку');
  if (!project.rightsConfirmed)
    issues.push('Подтвердите право коммерческого использования материалов');
  if (!project.scenes.some((scene) => scene.kind === 'end'))
    issues.push('Добавьте финальную сцену');
  project.scenes.forEach((scene, i) => {
    if (
      project.premiumMode === 'lite' &&
      scene.productLayer &&
      (scene.media !== 'image' || !bottle?.toLowerCase().endsWith('.png'))
    ) {
      issues.push(
        `Сцена ${i + 1}: для слоя флакона нужны фон-изображение и фото флакона в PNG с прозрачностью`,
      );
    }
    if (!hasSceneMedia(scene, project)) {
      issues.push(
        `Сцена ${i + 1}: загрузите ${project.premiumMode === 'lite' ? 'растровый кадр или видеоклип' : 'видеоклип'}`,
      );
    } else if (!sceneApproved(scene, project)) {
      issues.push(`Сцена ${i + 1}: утвердите текущую версию`);
    }
  });
  return issues;
}

// Continue playing the outgoing source under the incoming scene.
export function incomingOverlap(scenes: Scene[], index: number) {
  if (index === 0 || !scenes[index].background || !scenes[index - 1].background)
    return 0;
  return Math.min(
    scenes[index].transition,
    Math.floor(scenes[index].frames / 3),
  );
}
