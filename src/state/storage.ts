import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { TokenStore } from '@/api/http';

const KEY = 'interride.refresh';

/** Android Keystore or iOS Keychain. The web build is for previews only and has neither. */
export const tokenStore: TokenStore = Platform.OS === 'web'
  ? { get: () => AsyncStorage.getItem(KEY), set: (v) => (v ? AsyncStorage.setItem(KEY, v) : AsyncStorage.removeItem(KEY)) }
  : { get: () => SecureStore.getItemAsync(KEY), set: (v) => (v ? SecureStore.setItemAsync(KEY, v) : SecureStore.deleteItemAsync(KEY)) };

const DEMO_KEY = 'interride.demo';
export const demoStore = {
  load: () => AsyncStorage.getItem(DEMO_KEY),
  save: (json: string) => AsyncStorage.setItem(DEMO_KEY, json),
};
