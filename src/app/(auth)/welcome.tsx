import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { demo } from '@/state/session';
import { Button, Icon, Notice, Row, Screen, strong, Txt, type IconName } from '@/ui/kit';
import { colors, font, space } from '@/ui/theme';

const POINTS: [IconName, string, string][] = [
  ['shield-checkmark-outline', 'Checked drivers', 'Identity, licence and vehicle are reviewed before anyone can post a trip.'],
  ['pricetag-outline', 'Agree the fare', 'Book at the listed price or make an offer.'],
  ['card-outline', 'Pay in the app', 'Your seat is confirmed once your payment is verified.'],
];

export default function Welcome() {
  const router = useRouter();
  return (
    <Screen edges={['top', 'bottom']} lime footer={
      <>
        <Button title="Create account" onPress={() => router.push('/sign-up')} />
        <Button title="I already have an account" kind="plain" onPress={() => router.push('/sign-in')} />
      </>
    }>
      <Txt style={{ ...font.heavy, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 }}>Ride2Geda</Txt>
      <Txt kind="title" style={{ fontSize: 46, lineHeight: 48, letterSpacing: -1.8, marginTop: space.xl }}>Ride together. Split the cost.</Txt>
      <Txt style={{ fontSize: 18, lineHeight: 25 }}>Share a private car around Abuja, or to Benue and back.</Txt>
      <View style={{ gap: space.lg, marginVertical: space.lg }}>
        {POINTS.map(([icon, title, body]) => (
          <Row key={title} style={{ alignItems: 'flex-start', gap: space.md }}>
            <Icon name={icon} size={26} color={colors.green} />
            <View style={{ flex: 1 }}><Txt style={strong}>{title}</Txt><Txt>{body}</Txt></View>
          </Row>
        ))}
      </View>
      {demo ? <Notice tone="wait" title="Demo version">Trips, drivers and payments are made up and stay on this phone. No real money moves.</Notice> : null}
    </Screen>
  );
}
