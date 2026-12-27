import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { SavedSession, TokenStore } from '@/api/http';

const KEY = 'ride2geda.session';
const parse = (json: string | null) => JSON.parse(json ?? 'null') as SavedSession | null;

/** Android Keystore or iOS Keychain. The web build is for previews only and has neither. */
export const tokenStore: TokenStore = Platform.OS === 'web'
  ? { get: async () => parse(await AsyncStorage.getItem(KEY)), set: (s) => (s ? AsyncStorage.setItem(KEY, JSON.stringify(s)) : AsyncStorage.removeItem(KEY)) }
  : { get: async () => parse(await SecureStore.getItemAsync(KEY)), set: (s) => (s ? SecureStore.setItemAsync(KEY, JSON.stringify(s)) : SecureStore.deleteItemAsync(KEY)) };

const DEMO_KEY = 'ride2geda.demo';
export const demoStore = {
  load: () => AsyncStorage.getItem(DEMO_KEY),
  save: (json: string) => AsyncStorage.setItem(DEMO_KEY, json),
};
