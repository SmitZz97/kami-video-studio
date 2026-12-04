import React from 'react';
import { AbsoluteFill, Easing, Img, useCurrentFrame } from 'remotion';
import { assetUrl, type Scene } from './project';

export function LiteShot({
  scene,
  assetBase,
  product,
  filter,
}: {
  scene: Scene;
  assetBase: string;
  product?: string;
  filter: string;
}) {
  const frame = useCurrentFrame();
  const progress = Easing.inOut(Easing.sin)(
    Math.min(1, frame / Math.max(1, scene.frames - 1)),
  );
  const scale =
    scene.camera === 'push'
      ? 1.01 + 0.065 * progress
      : scene.camera === 'pull'
        ? 1.075 - 0.065 * progress
        : scene.camera === 'slide'
          ? 1.065
          : 1;
  const pan = scene.camera === 'slide' ? (progress - 0.5) * 53 : 0;
  const photo =
    product && scene.productLayer ? assetUrl(assetBase, product) : undefined;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Img
        src={assetUrl(assetBase, scene.background!)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `translateX(${pan}px) scale(${scale})`,
          filter,
        }}
      />
      {photo && (
        <AbsoluteFill
          style={{
            transform: `translateX(${-pan * 0.38}px) scale(${1 + (scale - 1) * 0.5})`,
          }}
        >
          {scene.reflection && (
            <Img
              src={photo}
              style={{
                position: 'absolute',
                left: 251,
                top: 1158,
                width: 578,
                height: 640,
                objectFit: 'contain',
                transform: 'scaleY(-0.54)',
                transformOrigin: 'center top',
                translate: '0 346px',
                opacity: 0.21,
                filter: 'blur(4px)',
                maskImage: 'linear-gradient(transparent 45%, black)',
              }}
            />
          )}
          <Img
            src={photo}
            style={{
              position: 'absolute',
              left: 251,
              top: 518,
              width: 578,
              height: 640,
              objectFit: 'contain',
              objectPosition: 'center bottom',
            }}
          />
        </AbsoluteFill>
      )}
      {scene.light && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at ${28 + 42 * progress}% 32%, #d8edff2c, transparent 58%)`,
            mixBlendMode: 'screen',
            pointerEvents: 'none',
          }}
        />
      )}
    </AbsoluteFill>
  );
}
