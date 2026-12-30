// "Add files" (spec/SPEC.md, R3.2): the phone's file picker, asked for several files at once. A flow
// can't use the system's picker, so a preview build takes files that the app makes itself.
import { renderTune, WAV_RATE, wavOf } from '@pocket-music-player/shared';
import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { PickedFile } from './add';

/** Every kind of audio. Some Android phones call FLAC by the second name. */
const TYPES = ['audio/*', 'application/x-flac'];

const MADE_FILES = 25;
/** Long enough that a flow can start one and still find it playing. */
const MADE_SECONDS = 30;

/** One second of a note of its own, again and again, so that no two files are alike. */
function makeFile(folder: Directory, number: number): PickedFile {
  const note = { step: 0, hz: 220 + 20 * number, steps: 1, level: 0.2, wave: 'sine' as const };
  // The phones are little-endian, as WAV is.
  const round = new Uint8Array(
    renderTune({ stepSeconds: 1, steps: 1, notes: [note] }, WAV_RATE).buffer,
  );
  const sound = new Uint8Array(round.length * MADE_SECONDS);
  for (let second = 0; second < MADE_SECONDS; second++) sound.set(round, second * round.length);

  const name = `Preview song ${String(number).padStart(2, '0')}.wav`;
  const file = new File(folder.uri, name);
  file.writeSync(wavOf(sound.length / 2));
  file.writeSync(sound, { append: true });
  // A copy, though not the picker's: it is there for the library alone, which moves or deletes it.
  return { uri: file.uri, name, bytes: file.size, isCopy: true };
}

function makeFiles(): PickedFile[] {
  const folder = new Directory(Paths.cache, 'picked');
  folder.create({ intermediates: true, idempotent: true });
  return Array.from({ length: MADE_FILES }, (_, i) => makeFile(folder, i + 1));
}

/** The files the listener picked: none if the picker was left. Rejects if the picker fails. */
export async function pickFiles(): Promise<PickedFile[]> {
  if (process.env.EXPO_PUBLIC_ENVIRONMENT === 'preview') return makeFiles();

  const { assets } = await getDocumentAsync({
    type: TYPES,
    multiple: true,
    // Android then reads the original. iPhone's picker makes its copy whatever this says.
    copyToCacheDirectory: false,
  });
  const isCopy = Platform.OS === 'ios';
  return (assets ?? []).map(({ uri, name, size }) => ({ uri, name, bytes: size ?? null, isCopy }));
}
