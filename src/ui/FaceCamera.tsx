import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Vibration, View } from 'react-native';
import { Camera, CommonResolutions, useCameraDevice, useCameraPermission, usePhotoOutput } from 'react-native-vision-camera';
import { createFaceDetectorOutput, createImageFaceDetector, type Face as Detected } from 'react-native-vision-camera-face-detector';
import type { LivenessStep } from '@/api/contract';
import { judge, type Face } from '@/lib/liveness';
import { Button, Loading, Notice, Txt } from './kit';
import { colors, space } from './theme';

export interface FaceCameraProps {
  step: LivenessStep;
  /** The address of a photo that shows the step. */
  onPhoto: (uri: string) => void;
}

/** Photos of a face don't stay on the phone. */
export function discardPhoto(uri: string) {
  try { new File(uri).delete(); } catch { /* already gone */ }
}

const read = (f: Detected): Face => ({
  yaw: f.yawAngle, pitch: f.pitchAngle, size: f.bounds.width / Math.min(f.frameWidth, f.frameHeight),
  leftEyeOpen: f.leftEyeOpenProbability, rightEyeOpen: f.rightEyeOpenProbability, smiling: f.smilingProbability,
});

/** Made once: the detector is part of the camera session, and a new one would restart the camera. */
function makeDetector() {
  let listener: (faces: Face[]) => void = () => {};
  return {
    output: createFaceDetectorOutput({
      performanceMode: 'fast', runClassifications: true, minFaceSize: 0.2,
      onFacesDetected: (faces) => listener(faces.map(read)),
      onError: () => {},
    }),
    stills: createImageFaceDetector({ performanceMode: 'accurate', runClassifications: true }),
    listen: (to: typeof listener) => { listener = to; },
  };
}

/** Watches the front camera and takes a photo by itself when the person does the step. */
export function FaceCamera(props: FaceCameraProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  useEffect(() => { if (!hasPermission && canRequestPermission) void requestPermission(); }, [hasPermission, canRequestPermission, requestPermission]);
  if (hasPermission) return <Watching {...props} />;
  if (canRequestPermission) return <Loading />;
  return (
    <View style={{ gap: space.md }}>
      <Notice tone="bad" title="InterRide can't use the camera">Allow the camera in your phone settings, then come back here.</Notice>
      <Button title="Open settings" onPress={() => void Linking.openSettings()} />
    </View>
  );
}

const HOLD_READINGS = 2;
const READ_PROMPT_MS = 900;
const HELP_AFTER_MS = 12000;

function Watching({ step, onPhoto }: FaceCameraProps) {
  const device = useCameraDevice('front');
  const [detector] = useState(makeDetector);
  const photo = usePhotoOutput({ targetResolution: CommonResolutions.HD_4_3, containerFormat: 'jpeg', quality: 0.8 });
  const [hint, setHint] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const [awake, setAwake] = useState(true);
  const [stuckOn, setStuckOn] = useState<LivenessStep | null>(null);
  const busy = useRef(false);
  const held = useRef(0);
  const notBefore = useRef(0);
  const restPitch = useRef(0);
  const open = useRef(true);

  useEffect(() => {
    const s = AppState.addEventListener('change', (now) => setAwake(now === 'active'));
    open.current = true;
    return () => { open.current = false; s.remove(); };
  }, []);

  useEffect(() => {
    held.current = 0;
    notBefore.current = Date.now() + READ_PROMPT_MS;
    const t = setTimeout(() => setStuckOn(step), HELP_AFTER_MS);
    return () => clearTimeout(t);
  }, [step]);

  /** Taken by hand, the photo goes on as it is, and the server judges it. */
  const take = async (byHand: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { filePath } = await photo.capturePhotoToFile({ enableShutterSound: false }, {});
      const uri = filePath.startsWith('file://') ? filePath : `file://${filePath}`;
      if (!open.current) { discardPhoto(uri); return; }
      if (!byHand && !showsStep(uri)) {
        discardPhoto(uri);
        setHint('Hold it a little longer.');
        return;
      }
      Vibration.vibrate(120);
      setHint(null);
      onPhoto(uri);
    } catch {
      setHint("The photo didn't work. Hold still and try again.");
    } finally {
      held.current = 0;
      busy.current = false;
    }
  };

  /** The movement may be over by the time the photo is taken. */
  const showsStep = (uri: string) => {
    try {
      return judge(step, detector.stills.detectFaces({ uri }).map(read), restPitch.current, true).ok;
    } catch {
      return true;
    }
  };

  useEffect(() => {
    detector.listen((faces) => {
      if (busy.current || Date.now() < notBefore.current) return;
      const seen = judge(step, faces, restPitch.current);
      setHint(seen.hint);
      held.current = seen.ok ? held.current + 1 : 0;
      if (held.current < HOLD_READINGS) return;
      if (step === 'look_straight') restPitch.current = faces[0].pitch;
      void take(false);
    });
    return () => detector.listen(() => {});
  });

  if (!device || broken) return <Notice tone="bad" title="The camera didn't open">Close other apps that use the camera, then start the face check again.</Notice>;
  return (
    <View style={{ gap: space.md, alignItems: 'center' }}>
      <View style={styles.oval}>
        {/* The photos must not be mirrored, so the camera isn't, and only this picture is turned round. */}
        <Camera style={[StyleSheet.absoluteFill, { transform: [{ scaleX: -1 }] }]} device={device} isActive={awake} outputs={[detector.output, photo]}
          mirrorMode="off" implementationMode="compatible" resizeMode="cover" onError={() => setBroken(true)} />
      </View>
      <View accessibilityLiveRegion="polite" style={{ minHeight: 24 }}><Txt style={{ textAlign: 'center' }}>{hint ?? ' '}</Txt></View>
      {stuckOn === step ? <Button title="Take the photo myself" kind="plain" icon="camera-outline" onPress={() => void take(true)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  oval: { width: 252, height: 336, borderRadius: 126, overflow: 'hidden', borderWidth: 4, borderColor: colors.green, backgroundColor: colors.ink },
});
