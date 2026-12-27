import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import type { Vehicle } from '@/api/contract';
import { verificationLook } from '@/lib/status';
import { api, useMe } from '@/state/session';
import { Button, Card, Chip, Icon, Loading, LoadFailed, Notice, Row, Screen, strong, Txt } from './kit';
import { carLabel, DemoControl, live } from './parts';
import { colors } from './theme';

export const useVehicles = () => useQuery({ queryKey: ['vehicles'], queryFn: api.vehicles, ...live(60000) });

/** Shows the steps to become a driver until both the driver and one vehicle are approved. The server refuses trips until then anyway. */
export function DriverGate({ title, children }: { title: string; children: (approved: Vehicle[]) => ReactNode }) {
  const router = useRouter();
  const me = useMe();
  const vehicles = useVehicles();
  const verification = useQuery({ queryKey: ['driver'], queryFn: api.driverVerification, ...live(60000) });
  const retry = () => { void me.refetch(); void vehicles.refetch(); void verification.refetch(); };
  if (me.isPending || vehicles.isPending || verification.isPending) return <Loading />;
  if (me.isError || vehicles.isError || verification.isError) return <LoadFailed error={me.error ?? vehicles.error ?? verification.error} retry={retry} />;

  const { status, reason } = verification.data;
  const approved = vehicles.data.filter((v) => v.status === 'approved');
  if (status === 'approved' && approved.length) return children(approved);

  const canSubmit = ['not_submitted', 'needs_update', 'rejected', 'expired'].includes(status);
  const waiting = status === 'pending' || vehicles.data.some((v) => v.status === 'pending');
  return (
    <Screen onRefresh={retry}>
      <Txt kind="title">{title}</Txt>
      <Txt style={{ color: colors.muted }}>Before you can post trips, we check you and your car. This keeps passengers and drivers safe.</Txt>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Txt kind="heading">1. You</Txt><Chip {...verificationLook[status]} /></Row>
        <Txt kind="small">Your ID, driver&apos;s licence and a selfie.</Txt>
        {reason ? <Notice tone="bad" title="What our team said">{reason}</Notice> : null}
        {canSubmit ? <Button title={status === 'not_submitted' ? 'Start verification' : 'Send again'} onPress={() => router.push('/driver/verification')} />
          : status === 'suspended' ? <Button title="Contact support" kind="plain" onPress={() => router.push('/support')} /> : null}
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Txt kind="heading">2. Your car</Txt>{vehicles.data.length === 0 ? <Chip {...verificationLook.not_submitted} /> : null}</Row>
        <Txt kind="small">Registration, insurance and roadworthiness papers.</Txt>
        {vehicles.data.map((v) => <VehicleRow key={v.id} v={v} />)}
        {!vehicles.data.some((v) => v.status === 'pending') ? <Button title="Add a vehicle" kind={vehicles.data.length ? 'plain' : 'primary'} onPress={() => router.push('/driver/vehicle')} /> : null}
      </Card>
      {waiting ? (
        <>
          <Notice tone="wait" title="We are checking your details">You&apos;ll get a notification when there is a decision.</Notice>
          <DemoControl title="Approve my details" hint="play InterRide's reviewer." run={(d) => d.demoApproveDriver()} />
        </>
      ) : null}
    </Screen>
  );
}

export function VehicleRow({ v }: { v: Vehicle }) {
  const router = useRouter();
  const redo = ['needs_update', 'rejected', 'expired'].includes(v.status);
  return (
    <Card onPress={redo ? () => router.push({ pathname: '/driver/vehicle', params: { id: v.id } }) : undefined} label={`${carLabel(v)}, ${verificationLook[v.status].label}`}>
      <Row>
        <Icon name="car-outline" />
        <Txt style={[strong, { flex: 1 }]}>{carLabel(v)}</Txt>
        <Chip {...verificationLook[v.status]} />
      </Row>
      <Txt kind="small">{v.plateNumber} · {v.colour} · up to {v.capacity} passengers</Txt>
      {v.reason ? <Notice tone="bad">{v.reason}</Notice> : null}
      {redo ? <Txt kind="small" style={{ color: colors.green }}>Tap to correct and send again</Txt> : null}
    </Card>
  );
}
