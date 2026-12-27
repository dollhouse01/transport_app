import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, use, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppError } from '@/api/client';
import { colors, font, radius, space } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 20, color = colors.ink }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color} />;

export function Txt({ kind = 'body', style, children, numberOfLines }: {
  kind?: 'title' | 'heading' | 'body' | 'small' | 'label' | 'price'; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number;
}) {
  return (
    <Text accessibilityRole={kind === 'title' ? 'header' : undefined} numberOfLines={numberOfLines} style={[styles.text, styles[kind], style]}>{children}</Text>
  );
}

export function Screen({ children, footer, onRefresh, refreshing = false, edges = [], lime = false }: {
  children: ReactNode; footer?: ReactNode; onRefresh?: () => void; refreshing?: boolean; edges?: ('top' | 'bottom')[]; lime?: boolean;
}) {
  return (
    <SafeAreaView style={[styles.screen, lime && styles.lime]} edges={edges}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} /> : undefined}>
          {children}
        </ScrollView>
        {footer ? <View style={[styles.footer, lime && styles.lime]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children, onPress, accent, style, label }: {
  children: ReactNode; onPress?: () => void; accent?: boolean; style?: StyleProp<ViewStyle>; label?: string;
}) {
  const box = [styles.card, accent && styles.accent, style];
  if (!onPress) return <View style={box}>{children}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [box, pressed && { opacity: 0.8 }]}>{children}</Pressable>;
}

/** Fields share the width when side by side, and must not stretch in a column, where that would flatten them. */
const InRow = createContext(false);
const useFieldBox = (): ViewStyle => ({ gap: space.xs, ...(use(InRow) ? { flex: 1 } : {}) });

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <InRow value><View style={[styles.row, style]}>{children}</View></InRow>;

/** One line of a summary: a label on the left, its value on the right. */
export const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <View style={styles.line}>
    <Txt style={[{ color: colors.muted }, strong && styles.strong]}>{label}</Txt>
    <Txt style={[{ flexShrink: 1, textAlign: 'right' }, strong && styles.strong]}>{value}</Txt>
  </View>
);

export function Button({ title, onPress, kind = 'primary', busy, disabled, style, icon }: {
  title: string; onPress: () => void; kind?: 'primary' | 'offer' | 'plain' | 'danger' | 'link'; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: IconName;
}) {
  const off = disabled || busy;
  const ink = { primary: colors.white, offer: colors.ink, plain: colors.ink, danger: colors.white, link: colors.green }[kind];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [styles.button, styles[`b_${kind}`], pressed && { opacity: 0.8 }, off && { opacity: 0.5 }, style]}>
      {busy ? <ActivityIndicator color={ink} /> : (
        <>
          {icon ? <Icon name={icon} size={18} color={ink} /> : null}
          <Text style={[styles.buttonText, { color: ink }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  const box = useFieldBox();
  return (
    <View style={box}>
      <Txt kind="label">{label}</Txt>
      <TextInput accessibilityLabel={label} placeholderTextColor="#77768A" {...props}
        style={[styles.field, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, !!error && { borderColor: colors.red }, props.style]} />
      {error ? <Txt kind="small" style={{ color: colors.red }}>{error}</Txt> : hint ? <Txt kind="small">{hint}</Txt> : null}
    </View>
  );
}

export interface Option { value: string; label: string; detail?: string }

/** A field that opens a list to pick from. */
export function Select({ label, value, options, onChange, placeholder = 'Choose', error, search }: {
  label: string; value: string | null; options: Option[]; onChange: (value: string) => void; placeholder?: string; error?: string | null; search?: boolean;
}) {
  const box = useFieldBox();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const shown = options.filter((o) => `${o.label} ${o.detail ?? ''}`.toLowerCase().includes(text.trim().toLowerCase()));
  const current = options.find((o) => o.value === value);
  return (
    <View style={box}>
      <Txt kind="label">{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? placeholder}`} onPress={() => { setText(''); setOpen(true); }}
        style={[styles.field, styles.select, !!error && { borderColor: colors.red }]}>
        <Txt numberOfLines={1} style={[{ flex: 1 }, !current && { color: '#77768A' }]}>{current?.label ?? placeholder}</Txt>
        <Icon name="chevron-down" size={18} />
      </Pressable>
      {error ? <Txt kind="small" style={{ color: colors.red }}>{error}</Txt> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        {search ? <TextInput accessibilityLabel={`Search ${label}`} placeholder="Search" placeholderTextColor="#77768A" value={text} onChangeText={setText} style={styles.field} /> : null}
        <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
          {shown.map((o) => (
            <Pressable key={o.value} accessibilityRole="button" accessibilityLabel={o.label} style={styles.option} onPress={() => { onChange(o.value); setOpen(false); }}>
              <View style={{ flex: 1 }}>
                <Txt style={o.value === value && styles.strong}>{o.label}</Txt>
                {o.detail ? <Txt kind="small">{o.detail}</Txt> : null}
              </View>
              {o.value === value ? <Icon name="checkmark" color={colors.green} /> : null}
            </Pressable>
          ))}
          {shown.length === 0 ? <Txt style={{ paddingVertical: space.lg, color: colors.muted }}>Nothing matches.</Txt> : null}
        </ScrollView>
      </Sheet>
    </View>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.scrim}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <InRow value={false}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <Row>
            <Txt kind="heading" style={{ flex: 1 }}>{title}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={onClose}><Icon name="close" size={24} /></Pressable>
          </Row>
          {children}
        </SafeAreaView>
        </InRow>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Stepper({ label, value, min = 1, max, onChange }: { label: string; value: number; min?: number; max: number; onChange: (n: number) => void }) {
  const box = useFieldBox();
  const step = (n: number, name: string, icon: IconName) => {
    const off = n < min || n > max;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={off} onPress={() => onChange(n)} style={[styles.step, off && { opacity: 0.35 }]}>
        <Icon name={icon} color={colors.green} />
      </Pressable>
    );
  };
  return (
    <View style={box}>
      <Txt kind="label">{label}</Txt>
      <View style={[styles.field, styles.stepper]}>
        {step(value - 1, `Fewer ${label.toLowerCase()}`, 'remove')}
        <Txt style={styles.strong}>{value}</Txt>
        {step(value + 1, `More ${label.toLowerCase()}`, 'add')}
      </View>
    </View>
  );
}

export function Checkbox({ checked, onChange, error, children }: { checked: boolean; onChange: (checked: boolean) => void; error?: string | null; children: ReactNode }) {
  return (
    <View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Row>
          <Icon name={checked ? 'checkbox' : 'square-outline'} size={24} color={colors.green} />
          <Txt style={{ flex: 1, fontSize: 14 }}>{children}</Txt>
        </Row>
      </Pressable>
      {error ? <Txt kind="small" style={{ color: colors.red }}>{error}</Txt> : null}
    </View>
  );
}

type Tone = 'good' | 'wait' | 'bad' | 'plain';
const TONES: Record<Tone, [string, string]> = {
  good: [colors.greenSoft, colors.green], wait: [colors.yellowSoft, '#7A5B00'], bad: [colors.redSoft, colors.red], plain: ['#E9ECE7', colors.muted],
};
export const Chip = ({ label, tone = 'good' }: { label: string; tone?: Tone }) => (
  <View style={[styles.chip, { backgroundColor: TONES[tone][0] }]}><Text style={[styles.chipText, { color: TONES[tone][1] }]}>{label}</Text></View>
);

export function Notice({ tone = 'good', title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  return (
    <View accessibilityRole={tone === 'bad' ? 'alert' : undefined} style={[styles.notice, { backgroundColor: TONES[tone][0] }]}>
      {title ? <Txt style={styles.strong}>{title}</Txt> : null}
      {children ? <Txt style={{ fontSize: 14, color: tone === 'bad' ? colors.red : colors.muted }}>{children}</Txt> : null}
    </View>
  );
}

export const Loading = () => <View style={{ padding: 48 }}><ActivityIndicator size="large" color={colors.green} accessibilityLabel="Loading" /></View>;

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={36} color={colors.muted} />
      <Txt style={styles.strong}>{title}</Txt>
      {body ? <Txt style={{ textAlign: 'center', color: colors.muted }}>{body}</Txt> : null}
      {action}
    </View>
  );
}

export function problem(e: unknown) {
  if (e instanceof AppError) return Object.values(e.fields).join(' ') || e.message;
  return 'Something went wrong. Try again.';
}

export const LoadFailed = ({ error, retry }: { error: unknown; retry: () => void }) => (
  <Empty icon="cloud-offline-outline" title="This didn't load" body={problem(error)} action={<Button title="Try again" kind="plain" onPress={retry} />} />
);

export const strong = font.bold;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  lime: { backgroundColor: colors.lime, borderTopWidth: 0 },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl, width: '100%', maxWidth: 560, alignSelf: 'center' },
  footer: { padding: space.lg, gap: space.sm, backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.line },
  text: { ...font.text, color: colors.ink },
  title: { ...font.heavy, fontSize: 26, lineHeight: 31, letterSpacing: -0.5 },
  heading: { ...font.bold, fontSize: 18, lineHeight: 23 },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 14, lineHeight: 19, color: colors.muted },
  label: { ...font.bold, fontSize: 14, lineHeight: 19 },
  price: { ...font.bold, fontSize: 20, lineHeight: 25 },
  strong,
  card: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.sm },
  accent: { borderLeftWidth: 5, borderLeftColor: colors.green },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  button: { minHeight: 48, borderRadius: radius.sm, paddingHorizontal: space.md, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...font.bold, fontSize: 16, lineHeight: 21, textAlign: 'center' },
  b_primary: { backgroundColor: colors.green },
  b_offer: { backgroundColor: colors.lime },
  b_plain: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  b_danger: { backgroundColor: colors.red },
  b_link: {},
  field: { ...font.text, minHeight: 48, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field, paddingHorizontal: space.md, paddingVertical: 10, fontSize: 16, color: colors.ink },
  select: { flexDirection: 'row', alignItems: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderColor: colors.line },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(21,18,45,0.5)' },
  sheet: { maxHeight: '94%', backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: space.lg, gap: space.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xs, paddingVertical: 0 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  chipText: { ...font.bold, fontSize: 13 },
  notice: { borderRadius: radius.sm, padding: space.md, gap: 2 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: 48, paddingHorizontal: space.lg },
});
