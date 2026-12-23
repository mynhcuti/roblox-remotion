import React, {useLayoutEffect, useRef} from 'react';
import {drawInsert} from '../../explainer-video/factory/illustration.js';
import type {IllustrationSpan} from '../animation/illustrations';

type Props = {span: IllustrationSpan; frame: number; width: number; height: number; fps: number};
export const StoryIllustration: React.FC<Props> = ({span, frame, width, height, fps}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    drawInsert(ref.current!, span.clip, frame - span.startFrame, span.endFrame - span.startFrame, fps);
  }, [span, frame, width, height, fps]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      style={{width: '100%', height: '100%', display: 'block'}}
    />
  );
};
