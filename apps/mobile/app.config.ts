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
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'com.bjdealey.pocketmusicplayer',
    supportsTablet: false,
    // Apple's export-compliance question: the app only uses HTTPS and what the system provides.
    // Change it if the app adds encryption of its own.
    config: { usesNonExemptEncryption: false },
    // Each screen has its say about the status bar, so that the player's can hide it.
    infoPlist: { UIViewControllerBasedStatusBarAppearance: true },
  },
  android: {
    package: 'com.bjdealey.pocketmusicplayer',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#1f3a5f' },
    allowBackup: false,
    // The one permission a person is asked for: without it Android shows no playback controls.
    // expo-audio's plugin only adds it for recording.
    permissions: ['android.permission.POST_NOTIFICATIONS'],
    // Expo's template and the packages ask for these. The app uses none of them: files come from the
    // system's picker, and the tilt needs no activity recognition.
    blockedPermissions: [
      'android.permission.ACTIVITY_RECOGNITION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    'expo-router',
    'expo-asset',
    [
      'expo-audio',
      {
        microphonePermission: false,
        recordAudioAndroid: false,
        enableBackgroundRecording: false,
        enableBackgroundPlayback: true,
      },
    ],
    ...sentryUpload,
  ],
  extra: {
    // When this build was made: the app says from it when a TestFlight build ends.
    builtAt: new Date().toISOString(),
    // Which project at Expo this is. Empty until the owner has made one: setup says how.
    ...(product.mobile.expoProject ? { eas: { projectId: product.mobile.expoProject } } : {}),
  },
};

export default config;
