import { useMemo } from 'react';
import { Image, View } from 'react-native';
import type { LivenessStep } from '@/api/contract';
import type { FaceCameraProps } from './FaceCamera';
import { Button, Txt } from './kit';
import { colors, space } from './theme';

export const discardPhoto = (_uri: string) => {};

/** A drawn face doing the step, mirrored for the screen as a selfie camera would show it. */
function draw(step: LivenessStep, mirrored: boolean) {
  const c = document.createElement('canvas');
  c.width = 480; c.height = 640;
  const g = c.getContext('2d')!;
  const side = (step === 'turn_left' ? 1 : step === 'turn_right' ? -1 : 0) * (mirrored ? -1 : 1);
  const down = step === 'nod' ? 40 : 0;
  g.fillStyle = '#CFE0D6'; g.fillRect(0, 0, 480, 640);
  g.fillStyle = colors.green; g.beginPath(); g.ellipse(240, 640, 200, 130, 0, 0, 7); g.fill();
  g.fillStyle = '#8A5A3B'; g.fillRect(200, 430, 80, 100);
  g.beginPath(); g.ellipse(240, 310 + down / 2, 125, 165, 0, 0, 7); g.fill();
  g.fillStyle = '#2A1C14'; g.beginPath(); g.ellipse(240 - side * 14, 200 + down, 130, 80 + down / 2, 0, Math.PI, 0); g.fill();
  g.strokeStyle = '#2A1C14'; g.lineWidth = 8; g.lineCap = 'round';
  for (const x of [-48, 48]) {
    const at = 240 + x + side * 50;
    g.beginPath();
    if (step === 'blink') g.arc(at, 285 + down, 18, 0.3, Math.PI - 0.3); else g.arc(at, 290 + down, 8, 0, 7);
    g.stroke();
  }
  g.beginPath(); g.moveTo(240 + side * 66, 310 + down); g.lineTo(240 + side * 78, 350 + down); g.stroke();
  g.beginPath();
  if (step === 'smile') { g.fillStyle = '#FFFFFF'; g.arc(240, 380, 48, 0, Math.PI); g.closePath(); g.fill(); } else { g.moveTo(212 + side * 50, 400 + down); g.lineTo(268 + side * 50, 400 + down); }
  g.stroke();
  return c.toDataURL('image/jpeg', 0.85);
}

/** The browser build is for previews only. It opens no camera, and sends a drawing instead of a photo. */
export function FaceCamera({ step, onPhoto }: FaceCameraProps) {
  const shown = useMemo(() => draw(step, true), [step]);
  return (
    <View style={{ gap: space.md, alignItems: 'center' }}>
      <View style={{ width: 252, height: 336, borderRadius: 126, overflow: 'hidden', borderWidth: 4, borderColor: colors.green }}>
        <Image source={{ uri: shown }} style={{ width: '100%', height: '100%' }} accessibilityLabel="A drawn face showing the movement" />
      </View>
      <Txt kind="small" style={{ textAlign: 'center' }}>This preview has no camera. On a phone, the photo is taken when you make the movement.</Txt>
      <Button title="I did it" onPress={() => onPhoto(draw(step, false))} />
    </View>
  );
}
