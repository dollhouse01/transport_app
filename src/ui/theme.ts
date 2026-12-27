/** Colours come from Ride2Geda's launch posters. */
export const colors = {
  bg: '#F5F7EF',
  card: '#FFFFFF',
  ink: '#15122D',
  muted: '#5D5A70',
  green: '#0B5D46',
  greenSoft: '#E4F1EC',
  /** Behind navy text only: nothing in white or green text is readable enough at small sizes. */
  lime: '#BFE925',
  limeSoft: '#F0FAC8',
  yellowSoft: '#FDF3D1',
  red: '#B3261E',
  redSoft: '#FBE9E7',
  line: '#DFE1E4',
  field: '#F5F7EF',
  white: '#FFFFFF',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 10, md: 14, pill: 999 } as const;

/** The posters' typeface. Each weight is its own family, so never add a fontWeight to these. */
export const font = {
  text: { fontFamily: 'BricolageGrotesque_500Medium', fontWeight: 'normal' },
  bold: { fontFamily: 'BricolageGrotesque_700Bold', fontWeight: 'normal' },
  heavy: { fontFamily: 'BricolageGrotesque_800ExtraBold', fontWeight: 'normal' },
} as const;
