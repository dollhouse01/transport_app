import { useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { verificationLook } from '@/lib/status';
import { useMe, useSession } from '@/state/session';
import { useVehicles, VehicleRow } from '@/ui/DriverGate';
import { Button, Card, Chip, Icon, Loading, LoadFailed, Notice, Row, Screen, Sheet, strong, Txt, type IconName } from '@/ui/kit';
import { Avatar } from '@/ui/parts';
import { colors } from '@/ui/theme';

export default function Account() {
  const router = useRouter();
  const { signOut, role, setRole } = useSession();
  const me = useMe();
  const vehicles = useVehicles();
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  if (me.isPending) return <Loading />;
  if (me.isError) return <LoadFailed error={me.error} retry={() => void me.refetch()} />;
  const m = me.data;
  const link = (icon: IconName, title: string, href: Href, extra?: ReactNode) => (
    <Card onPress={() => router.push(href)} label={title}><Row><Icon name={icon} color={colors.green} /><Txt style={{ flex: 1 }}>{title}</Txt>{extra}<Icon name="chevron-forward" size={18} color={colors.muted} /></Row></Card>
  );
  return (
    <Screen onRefresh={() => { void me.refetch(); void vehicles.refetch(); }}>
      <Card onPress={() => router.push('/profile')} label="Your details">
        <Row style={{ gap: 12 }}>
          <Avatar fileId={m.photoFileId} name={m.legalName} size={56} />
          <View style={{ flex: 1 }}><Txt kind="heading">{m.legalName}</Txt><Txt kind="small">{m.phone}</Txt></View>
          <Icon name="chevron-forward" size={18} color={colors.muted} />
        </Row>
      </Card>
      {!m.emergencyContact ? <Notice tone="wait" title="Add an emergency contact">Our safety team can reach them if you raise an SOS on a trip.</Notice> : null}
      {link('wallet-outline', 'Wallet', '/wallet')}
      {link('id-card-outline', 'Identity check', '/identity', <Chip {...verificationLook[m.kycStatus]} />)}
      {link('ticket-outline', 'Help and reports', '/support')}

      <Row style={{ justifyContent: 'space-between' }}><Txt kind="heading">Driving</Txt><Chip {...verificationLook[m.driverStatus]} /></Row>
      {m.driverStatus === 'approved' ? (
        <>
          {link('cash-outline', 'Earnings and bank account', '/driver/earnings')}
          {vehicles.data?.map((v) => <VehicleRow key={v.id} v={v} />)}
          <Button title="Add a vehicle" kind="plain" onPress={() => router.push('/driver/vehicle')} />
        </>
      ) : (
        <Card>
          <Txt style={strong}>{m.driverStatus === 'not_submitted' ? 'Become a driver' : 'Your driver application'}</Txt>
          <Txt kind="small">Share the empty seats on journeys you already make.</Txt>
          <Button title={m.driverStatus === 'not_submitted' ? 'Get started' : 'See progress'} onPress={() => { if (role !== 'driver') setRole('driver'); router.navigate('/post'); }} />
        </Card>
      )}
      <Button title="Sign out" kind="link" onPress={() => setLeaving(true)} />
      <Sheet open={leaving} onClose={() => setLeaving(false)} title="Sign out?">
        <Txt>You won&apos;t get trip alerts on this phone until you sign in again.</Txt>
        <Button title="Sign out" busy={busy} onPress={() => { setBusy(true); void signOut(); }} />
      </Sheet>
    </Screen>
  );
}
