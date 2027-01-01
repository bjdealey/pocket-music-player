import * as Sentry from '@sentry/react-native';
import config from '../../../sentry.config.json';

/** Starts Sentry once sentry.config.json has a DSN (it isn't secret, so it's committed). */
export function initSentry({ dsn }: { dsn: string } = config): void {
  if (!dsn) return;
  // The release's name comes from the native app. A build that isn't for the stores says so, and
  // then its errors stay out of production's.
  const environment =
    process.env.EXPO_PUBLIC_ENVIRONMENT ?? (__DEV__ ? 'development' : 'production');
  Sentry.init({
    dsn,
    environment,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    // No breadcrumbs: a line of the console, a screen's address, a request and a touch (Sentry.wrap
    // records the text of what is touched) can each hold a song's name.
    maxBreadcrumbs: 0,
    // The native part collects its own.
    enableAutoBreadcrumbTracking: false,
    enableNetworkBreadcrumbs: false,
    enableNetworkEventBreadcrumbs: false,
    beforeSend,
  });
}

/** What a report says in place of a text that could name a file. */
const HIDDEN = 'Hidden: it could name a file';

// The address of a file, or a folder the app works in: those of what is stored (spec/interfaces.md),
// and those each system gives it.
const NAMES_A_FILE =
  /file:|content:|\b(?:music|covers)\/|\/(?:music|covers|Documents|Library|Caches|Containers|DocumentPicker|cache|files|tmp|storage|sdcard|data\/data|data\/user)(?![\w-])/i;

/** The app's code in a build, as a stack trace names it. */
const BUNDLE = /^app:\/\/\/[\w.-]+bundle$/;

/** A copy of the value in which each text that could name a file is replaced, whole. */
function hidden<T>(value: T): T {
  if (typeof value === 'string') return (NAMES_A_FILE.test(value) ? HIDDEN : value) as T;
  if (Array.isArray(value)) return value.map(hidden) as T;
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [hidden(key), hidden(item)]),
  ) as T;
}

/**
 * Takes all text from the errors of an event. A stack is read from the error's text too, so a line
 * of a message can pass for a line of the stack, with a name as its function. So only the places in
 * the app's code are kept: the source maps give their functions' names again.
 */
function hideErrors(event: Sentry.ErrorEvent): void {
  if (event.message !== undefined) event.message = HIDDEN;
  delete event.logentry;
  for (const error of event.exception?.values ?? []) {
    error.value = HIDDEN;
    error.type = /^[A-Za-z]{0,40}(?:Error|Exception)$/.test(error.type ?? '')
      ? error.type
      : 'Error';
    delete error.mechanism?.data;
    if (!error.stacktrace) continue;
    error.stacktrace.frames = error.stacktrace.frames
      ?.filter(({ filename }) => BUNDLE.test(filename ?? ''))
      .map(({ filename, lineno, colno, in_app }) => ({ filename, lineno, colno, in_app }));
  }
}

/** The second net, after report.ts, for every error that wasn't reported by a code. */
function beforeSend(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  // What a thrown object holds is attached here as it is, and the app attaches nothing itself.
  delete event.extra;
  const texts = [
    event.message,
    event.logentry,
    ...(event.exception?.values ?? []).map(({ type, value, mechanism }) => [
      type,
      value,
      mechanism,
    ]),
  ];
  // Causes too: one of a chain that names a file can repeat what the others say.
  if (JSON.stringify(hidden(texts)) !== JSON.stringify(texts)) hideErrors(event);
  // Kept as they are: Sentry's notes for the sending, which aren't sent and can't be copied, and
  // the list of the app's compiled files, which the source maps are found by.
  const { sdkProcessingMetadata, debug_meta, ...rest } = event;
  return { ...hidden(rest), sdkProcessingMetadata, debug_meta };
}
