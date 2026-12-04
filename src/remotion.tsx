import React from 'react';
import { Composition, registerRoot } from 'remotion';
import demo from '../projects/demo.json';
import { Video } from './Video';
import {
  duration,
  FPS,
  HEIGHT,
  projectSchema,
  WIDTH,
  type VideoProps,
} from './project';

function Root() {
  const props: VideoProps = {
    project: projectSchema.parse(demo),
    assetBase: '/assets/',
  };
  return (
    <Composition
      id="KAMI"
      component={Video}
      durationInFrames={duration(props.project)}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={props}
      calculateMetadata={({ props }) => ({
        durationInFrames: duration(props.project),
      })}
    />
  );
}
registerRoot(Root);
