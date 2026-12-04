import React from 'react';
import { LiteShot } from './LiteShot';
import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
} from 'remotion';
import '@fontsource-variable/manrope';
import { assetUrl, timeline, type Scene, type VideoProps } from './project';
import { incomingOverlap } from './premium';
import { Subtitles } from './Subtitles';

function Footage({
  scene,
  assetBase,
  overlap,
  project,
}: {
  scene: Scene;
  assetBase: string;
  overlap: number;
  project: VideoProps['project'];
}) {
  const frame = useCurrentFrame();
  const { exposure, contrast, saturation } = scene.grade;
  const lite = project.premiumMode === 'lite';
  if (
    !scene.background ||
    (scene.media !== 'video' && !(lite && scene.media === 'image'))
  ) {
    return (
      <AbsoluteFill
        style={{
          background: '#090e17',
          justifyContent: 'center',
          alignItems: 'center',
          color: '#e6edf6',
          fontSize: 34,
        }}
      >
        {lite
          ? 'Загрузите фотографию или видео сцены'
          : 'Загрузите видеоклип сцены'}
      </AbsoluteFill>
    );
  }
  const opacity =
    overlap > 0
      ? Easing.inOut(Easing.sin)(Math.min(1, (frame + 1) / overlap))
      : 1;
  const filter = `brightness(${2 ** exposure}) contrast(${contrast}) saturate(${saturation})`;
  if (lite && scene.media === 'image') {
    return (
      <AbsoluteFill style={{ opacity }}>
        <LiteShot
          scene={scene}
          assetBase={assetBase}
          product={project.assets.bottle}
          filter={filter}
        />
      </AbsoluteFill>
    );
  }
  return (
    <OffthreadVideo
      src={assetUrl(assetBase, scene.background)}
      muted
      trimBefore={scene.trim}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        opacity,
        filter,
      }}
    />
  );
}

function Titles({ project, assetBase, scene }: VideoProps & { scene: Scene }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', color: '#f4f7fb' }}>
      {scene.kind === 'end' && (
        <>
          <AbsoluteFill
            style={{
              background:
                'linear-gradient(transparent 12%, #060d19c9 42%, #060d19cc 76%, transparent)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 475,
              left: 105,
              right: 105,
              textAlign: 'center',
              overflowWrap: 'anywhere',
            }}
          >
            {project.assets.logo && (
              <Img
                src={assetUrl(assetBase, project.assets.logo)}
                style={{ width: 635, height: 245, objectFit: 'contain' }}
              />
            )}
            <div
              style={{
                margin: '32px auto 35px',
                width: 84,
                height: 2,
                background: '#abc4dc',
              }}
            />
            <div
              style={{
                fontFamily: 'Georgia, serif',
                fontSize: 68,
                lineHeight: 1.08,
              }}
            >
              {project.title}
            </div>
            <div style={{ marginTop: 31, fontSize: 41, fontWeight: 650 }}>
              {project.cta}
            </div>
            <div style={{ marginTop: 19, fontSize: 32, color: '#c7e1f4' }}>
              {project.telegram}
            </div>
            <div style={{ marginTop: 43, fontSize: 23 }}>{project.credit}</div>
          </div>
        </>
      )}
      {project.subtitles && (
        <Subtitles text={scene.text} cue={scene.cue} frame={frame} />
      )}
    </AbsoluteFill>
  );
}

export function PremiumVideo(props: VideoProps) {
  const scenes = timeline(props.project);
  return (
    <AbsoluteFill
      style={{
        background: '#090e17',
        fontFamily: '"Manrope Variable", sans-serif',
      }}
    >
      {scenes.map((scene, i) => (
        <Sequence
          key={i}
          from={scene.start}
          durationInFrames={
            scene.frames + (scenes[i + 1] ? incomingOverlap(scenes, i + 1) : 0)
          }
        >
          <Footage
            scene={scene}
            assetBase={props.assetBase}
            overlap={incomingOverlap(scenes, i)}
            project={props.project}
          />
        </Sequence>
      ))}
      {scenes.map((scene, i) => (
        <Sequence key={i} from={scene.start} durationInFrames={scene.frames}>
          <Titles {...props} scene={scene} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
