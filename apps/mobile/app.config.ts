import type { ExpoConfig } from 'expo/config';
import product from '../../.factory/product.json';
import { version } from '../../package.json';

// Uploads source maps to Sentry in a native build. Without the token there is nothing to upload to, so
// the build leaves it out: the token is only at Expo, for release builds.
const sentryUpload: ExpoConfig['plugins'] = process.env.SENTRY_AUTH_TOKEN
  ? ['@sentry/react-native/expo']
  : [];

const config: ExpoConfig = {
  name: 'Pocket Music Player',
  slug: 'pocket-music-player',
  version,
  // The stores know the app by this identifier, so it can't change after the first release.
  scheme: 'com.bjdealey.pocketmusicplayer',
  platforms: ['ios', 'android'],
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'com.bjdealey.pocketmusicplayer',
    supportsTablet: true,
    // Apple's export-compliance question: the app only uses HTTPS and what the system provides.
    // Change it if the app adds encryption of its own.
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: 'com.bjdealey.pocketmusicplayer',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#1f3a5f' },
  },
  plugins: ['expo-router', ...sentryUpload],
  // Which project at Expo this is. Empty until the owner has made one: setup says how.
  extra: product.mobile.expoProject ? { eas: { projectId: product.mobile.expoProject } } : {},
};

export default config;
