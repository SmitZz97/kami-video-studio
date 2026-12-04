import React from 'react';

type CaptionProps = {
  text: string;
  cue: [number, number];
  frame: number;
};

export function Subtitles({ text, cue, frame }: CaptionProps) {
  if (!text || frame < cue[0] || frame >= cue[1]) return null;

  return (
    <div
      data-subtitle
      style={{
        position: 'absolute',
        left: 96,
        right: 96,
        bottom: 245,
        textAlign: 'center',
        fontSize: text.length > 70 ? 37 : 49,
        lineHeight: 1.19,
        overflowWrap: 'anywhere',
        fontWeight: 500,
        textShadow: '0 2px 18px #000',
        padding: '20px 25px',
        background: '#020912b0',
        borderRadius: 16,
      }}
    >
      {text}
    </div>
  );
}
