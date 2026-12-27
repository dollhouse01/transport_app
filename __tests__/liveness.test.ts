import type { LivenessStep } from '@/api/contract';
import { failureText, judge, type Face } from '@/lib/liveness';

const face = (f: Partial<Face> = {}): Face => ({ yaw: 0, pitch: 0, size: 0.4, leftEyeOpen: 0.95, rightEyeOpen: 0.95, smiling: 0.05, ...f });
const ok = (step: LivenessStep, f: Partial<Face>, rest = { yaw: 0, pitch: 0 }, loose = false) => judge(step, [face(f)], rest, loose).ok;

test('a photo is taken only for exactly one face at the right distance', () => {
  expect(judge('look_straight', [face()]).ok).toBe(true);
  expect(judge('look_straight', [])).toEqual({ ok: false, hint: 'Put your face inside the oval.' });
  expect(judge('look_straight', [face(), face()]).hint).toMatch('Only your face');
  expect(judge('look_straight', [face({ size: 0.1 })]).hint).toBe('Move closer.');
  expect(judge('look_straight', [face({ size: 0.95 })]).hint).toBe('Move back a little.');
});

test('an ordinary resting face does none of the movements', () => {
  for (const step of ['turn_left', 'turn_right', 'blink', 'smile', 'nod'] as const) expect(ok(step, {})).toBe(false);
});

test("turns follow the person's own left and right, and a wrong turn is pointed out", () => {
  expect(ok('turn_left', { yaw: 30 })).toBe(true);
  expect(ok('turn_right', { yaw: -30 })).toBe(true);
  expect(judge('turn_left', [face({ yaw: -30 })])).toEqual({ ok: false, hint: 'Turn the other way.' });
  expect(judge('turn_right', [face({ yaw: 30 })])).toEqual({ ok: false, hint: 'Turn the other way.' });
});

test('both eyes must be shut, and a phone that cannot read eyes never guesses', () => {
  expect(ok('blink', { leftEyeOpen: 0.05, rightEyeOpen: 0.05 })).toBe(true);
  expect(ok('blink', { leftEyeOpen: 0.05 })).toBe(false);
  expect(ok('blink', { leftEyeOpen: undefined, rightEyeOpen: undefined })).toBe(false);
  expect(judge('look_straight', [face({ leftEyeOpen: 0.1, rightEyeOpen: 0.1 })]).hint).toBe('Open your eyes.');
});

test('lowering the chin is measured from how the person held their head before', () => {
  expect(ok('nod', { pitch: -17 })).toBe(true);
  expect(ok('nod', { pitch: -17 }, { yaw: 0, pitch: -10 })).toBe(false);
  expect(ok('nod', { pitch: 0 }, { yaw: 0, pitch: 16 })).toBe(true);
});

test('a photo taken at the end of a movement still counts, one without it does not', () => {
  expect(ok('smile', { smiling: 0.6 })).toBe(false);
  expect(ok('smile', { smiling: 0.6 }, undefined, true)).toBe(true);
  expect(ok('smile', { smiling: 0.1 }, undefined, true)).toBe(false);
});

test('running out of time is not reported as a failed check', () => {
  expect(failureText({ status: 'expired', failure: null })).toMatch('5 minutes');
  expect(failureText({ status: 'failed', failure: 'no_face' })).toMatch("couldn't see your face");
});

test('a turn is measured from the first photo, as the server does, and must not go too far', () => {
  expect(ok('turn_left', { yaw: 30 }, { yaw: 9, pitch: 0 })).toBe(false);
  expect(ok('turn_left', { yaw: 35 }, { yaw: 9, pitch: 0 })).toBe(true);
  expect(judge('turn_right', [face({ yaw: -60 })]).hint).toMatch('Not so far');
});

test('the first photo is a resting face, so that a smile or shut eyes can be told apart later', () => {
  expect(judge('look_straight', [face({ smiling: 0.9 })]).hint).toMatch("Don't smile yet");
  expect(ok('look_straight', { smiling: undefined, leftEyeOpen: undefined, rightEyeOpen: undefined })).toBe(true);
});
