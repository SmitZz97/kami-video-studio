import React from 'react';
import { PremiumVideo } from './PremiumVideo';
import { Subtitles } from './Subtitles';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  interpolate,
  Video as BackgroundVideo,
  Sequence,
  useCurrentFrame,
} from 'remotion';
import { assetUrl, timeline, type Scene, type VideoProps } from './project';

const silver = '#d5e7f2';
const ease = Easing.inOut(Easing.sin);

function Shot({ scene, project, assetBase }: VideoProps & { scene: Scene }) {
  const frame = useCurrentFrame();
  const t = frame / Math.max(scene.frames - 1, 1);
  const pan = ease(t);
  const edge = Math.min(9, Math.floor(scene.frames / 3));
  const fade = interpolate(
    frame,
    [0, edge, scene.frames - 1 - edge, scene.frames - 1],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const background = scene.background
    ? assetUrl(assetBase, scene.background)
    : undefined;
  const bottle =
    project.assets.bottle && assetUrl(assetBase, project.assets.bottle);
  const logo = project.assets.logo && assetUrl(assetBase, project.assets.logo);
  const showBottle = scene.kind !== 'notes' && scene.kind !== 'end';
  const mirror = scene.kind === 'mirror';
  const close = scene.kind === 'close';
  const reveal = scene.kind === 'reveal';
  const bottleTop = close ? 280 : 365;
  const bottleWidth = close ? 820 : 640;

  return (
    <AbsoluteFill
      style={{ opacity: fade, fontFamily: 'Arial, sans-serif', color: silver }}
    >
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse at 54% 48%, #194364 0%, #0b223a 40%, #050d1a 74%)',
        }}
      />
      {background && (
        <AbsoluteFill
          style={{
            transform: `translateX(${(pan - 0.5) * 32}px) scale(${1.08 + pan * 0.06})`,
            opacity: scene.kind === 'notes' ? 0.94 : 0.65,
          }}
        >
          {scene.media === 'video' ? (
            <BackgroundVideo
              src={background}
              muted
              loop
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Img
              src={background}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )}
        </AbsoluteFill>
      )}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse at 55% 43%, transparent 32%, #030a1599 95%)',
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 530px 880px at ${27 + pan * 46}% 48%, #aadfff33, transparent 66%)`,
        }}
      />
      {mirror && (
        <div
          style={{
            position: 'absolute',
            top: 1220,
            width: '100%',
            height: 420,
            background:
              'repeating-radial-gradient(ellipse at 50% 0%, #91d7ff32 0px, transparent 9px, transparent 57px)',
            maskImage: 'linear-gradient(transparent, black 20%, transparent)',
            transform: `translateY(${pan * 25}px)`,
          }}
        />
      )}
      {showBottle && bottle && (
        <div
          style={{
            position: 'absolute',
            left: (1080 - bottleWidth) / 2,
            top: bottleTop,
            width: bottleWidth,
            height: 930,
            transform: `translate(${(pan - 0.5) * 18}px,${(pan - 0.5) * 26}px) scale(${1 + pan * (close ? 0.085 : 0.055)})`,
          }}
        >
          {mirror && (
            <Img
              src={bottle}
              style={{
                position: 'absolute',
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                top: 519,
                transform: 'scaleY(-.62)',
                transformOrigin: 'center',
                opacity: 0.25,
                filter: 'blur(8px)',
                maskImage: 'linear-gradient(transparent 55%, black)',
              }}
            />
          )}
          <Img
            src={bottle}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              opacity: reveal ? 0.47 + pan * 0.53 : 1,
            }}
          />
          {project.demo && project.assets.bottle === 'demo-bottle.svg' && (
            <div
              style={{
                position: 'absolute',
                bottom: 112,
                width: '100%',
                textAlign: 'center',
                fontSize: 23,
                letterSpacing: 5,
                color: '#e1f0fa',
              }}
            >
              МАКЕТ ФЛАКОНА
            </div>
          )}
        </div>
      )}
      {showBottle && !bottle && (
        <div
          style={{
            position: 'absolute',
            top: 680,
            width: '100%',
            textAlign: 'center',
            fontSize: 47,
          }}
        >
          Фото флакона отсутствует
        </div>
      )}
      {reveal && (
        <AbsoluteFill
          style={{
            background: `linear-gradient(115deg, transparent ${18 + pan * 42}%, #b8e9ff22 ${30 + pan * 42}%, transparent ${39 + pan * 42}%)`,
            mixBlendMode: 'screen',
          }}
        />
      )}
      {close && (
        <div
          style={{
            position: 'absolute',
            left: 100,
            right: 100,
            top: 1260,
            textAlign: 'center',
            fontFamily: 'Georgia, serif',
            fontSize: 61,
            overflowWrap: 'anywhere',
          }}
        >
          {project.title}
        </div>
      )}
      {scene.kind === 'end' && (
        <div
          style={{
            position: 'absolute',
            top: 548,
            left: 88,
            right: 88,
            textAlign: 'center',
            transform: `translateY(${(1 - pan) * 20}px)`,
          }}
        >
          {logo ? (
            <Img
              src={logo}
              style={{ width: 730, height: 290, objectFit: 'contain' }}
            />
          ) : (
            <div
              style={{
                fontFamily: 'Georgia, serif',
                fontSize: project.brand.length > 17 ? 65 : 92,
                overflowWrap: 'anywhere',
              }}
            >
              {project.brand}
            </div>
          )}
          <div
            style={{
              margin: '55px auto',
              height: 2,
              width: 118,
              background: '#96bdd7',
            }}
          />
          <div style={{ fontSize: 57, overflowWrap: 'anywhere' }}>
            {project.cta}
          </div>
          <div
            style={{
              fontSize: 43,
              marginTop: 28,
              color: '#a1d5f2',
              overflowWrap: 'anywhere',
            }}
          >
            {project.telegram}
          </div>
          <div
            style={{
              fontSize: 25,
              marginTop: 42,
              color: '#b1c5d5',
              overflowWrap: 'anywhere',
            }}
          >
            {project.credit}
          </div>
        </div>
      )}
      {project.subtitles && (
        <Subtitles text={scene.text} cue={scene.cue} frame={frame} />
      )}
    </AbsoluteFill>
  );
}

export function Video(props: VideoProps) {
  const { project, assetBase, audio } = props;
  const scenes = timeline(project);
  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(ellipse at 50% 42%, #122d49, #050d1a 68%)',
        fontFamily: 'Arial, sans-serif',
      }}
    >
      {!project.demo && <PremiumVideo {...props} />}
      {project.demo &&
        scenes.map((scene, i) => (
          <Sequence key={i} from={scene.start} durationInFrames={scene.frames}>
            <Shot {...props} scene={scene} />
          </Sequence>
        ))}
      {audio && project.assets.music && (
        <Audio
          src={assetUrl(assetBase, project.assets.music)}
          loop
          volume={(frame) => {
            const distance = Math.min(
              ...scenes
                .filter((s) => s.text)
                .map((s) =>
                  Math.max(
                    s.start + s.cue[0] - frame,
                    frame - (s.start + s.cue[1]),
                    0,
                  ),
                ),
            );
            return project.assets.voice
              ? project.mix.music * (0.25 + 0.42 * Math.min(1, distance / 9))
              : project.mix.music;
          }}
        />
      )}
      {audio && project.assets.voice && (
        <Audio
          src={assetUrl(assetBase, project.assets.voice)}
          volume={project.mix.voice}
        />
      )}
      {audio && project.assets.effects && (
        <Audio
          src={assetUrl(assetBase, project.assets.effects)}
          volume={project.mix.effects}
        />
      )}
      {project.demo && (
        <div
          style={{
            position: 'absolute',
            top: 97,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 24,
            letterSpacing: 4,
            color: '#cae3f1',
            textShadow: '0 2px 10px #000',
          }}
        >
          ДЕМО · МАТЕРИАЛЫ-ЗАГЛУШКИ
        </div>
      )}
    </AbsoluteFill>
  );
}
