import type { LivenessCheck, LivenessFailure, LivenessStep } from '@/api/contract';

/** What to tell the person. Left and right are their own, which is also how a mirror shows them. */
export const STEPS: Record<LivenessStep, { title: string; detail: string }> = {
  look_straight: { title: 'Look straight ahead', detail: 'Hold the phone level with your eyes.' },
  turn_left: { title: 'Turn your head to the left', detail: 'Slowly, and keep your eyes on the phone.' },
  turn_right: { title: 'Turn your head to the right', detail: 'Slowly, and keep your eyes on the phone.' },
  blink: { title: 'Close your eyes', detail: 'Keep them closed until the phone vibrates.' },
  smile: { title: 'Smile', detail: 'A big smile, showing your teeth.' },
  nod: { title: 'Lower your chin', detail: 'Nod down and hold it there.' },
};

const FAILURES: Record<LivenessFailure, string> = {
  not_live: "We couldn't confirm a live person in front of the camera. Use your own face, not a photo or a screen.",
  steps_not_followed: "The photos didn't match the movements. Follow each one and hold it until the phone vibrates.",
  no_face: "We couldn't see your face clearly. Face a light, and take off your cap or sunglasses.",
  several_faces: 'More than one face was in view. Try again where you are alone.',
  different_people: 'The photos looked like different people. The same person must do every movement.',
  bad_photo: 'The photos were too dark or blurred. Try again in better light and hold the phone still.',
};

export function failureText(c: Pick<LivenessCheck, 'status' | 'failure'>) {
  if (c.status === 'expired') return 'The check ran out of time. It must be finished within 5 minutes.';
  return c.failure ? FAILURES[c.failure] : "The check didn't work. Try again.";
}

/** One face as the phone's detector sees it, in a picture that is not mirrored. */
export interface Face {
  /** Degrees. Positive when the person turns to their own left. */
  yaw: number;
  /** Degrees. Positive when the person looks up. */
  pitch: number;
  /** The face's share of the picture's width. */
  size: number;
  /** 0 to 1. Missing when the phone can't tell. */
  leftEyeOpen?: number;
  rightEyeOpen?: number;
  smiling?: number;
}

/**
 * Whether the person is doing the step. It only decides when to take the photo, never whether the check passes: that is the
 * server's answer. It asks for a little more than the server needs, because the two measure angles differently. `rest` is how the
 * person held their head while looking straight. `loose` is for a photo already taken, which may catch the end of a movement.
 */
export function judge(step: LivenessStep, faces: Face[], rest: Pick<Face, 'yaw' | 'pitch'> = { yaw: 0, pitch: 0 }, loose = false): { ok: boolean; hint: string | null } {
  const no = (hint: string | null = null) => ({ ok: false, hint });
  if (!faces.length) return no('Put your face inside the oval.');
  if (faces.length > 1) return no('Only your face should be in view.');
  const f = faces[0];
  if (f.size < 0.2) return no('Move closer.');
  if (f.size > 0.9) return no('Move back a little.');
  const facing = Math.abs(f.yaw) <= 15;
  const eyes = f.leftEyeOpen === undefined || f.rightEyeOpen === undefined ? null : [f.leftEyeOpen, f.rightEyeOpen];
  switch (step) {
    case 'look_straight':
      if (Math.abs(f.yaw) > 10 || Math.abs(f.pitch) > 15) return no('Look straight at the phone.');
      if (eyes && Math.min(...eyes) < 0.5) return no('Open your eyes.');
      return (f.smiling ?? 0) > 0.4 ? no("Relax your face. Don't smile yet.") : { ok: true, hint: null };
    case 'turn_left':
    case 'turn_right': {
      const turned = (f.yaw - rest.yaw) * (step === 'turn_left' ? 1 : -1);
      if (turned > 45) return no('Not so far. Turn back a little.');
      return turned >= (loose ? 20 : 25) ? { ok: true, hint: null } : no(turned <= -15 ? 'Turn the other way.' : turned > 8 ? 'A little more.' : null);
    }
    case 'blink':
      if (!facing) return no('Face the phone.');
      return { ok: !!eyes && Math.max(...eyes) < (loose ? 0.35 : 0.2), hint: null };
    case 'smile':
      return { ok: (f.smiling ?? 0) >= (loose ? 0.55 : 0.75), hint: null };
    case 'nod': {
      const lowered = rest.pitch - f.pitch;
      return lowered >= (loose ? 11 : 15) ? { ok: true, hint: null } : no(lowered > 5 ? 'A little lower.' : null);
    }
  }
}
