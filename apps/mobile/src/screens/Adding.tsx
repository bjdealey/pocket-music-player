// Adding music (spec/SPEC.md, R3.2, R3.3 and "Key screens"): how far it is, Cancel, and at the end
// what was added and what was skipped, on top of "Your music". The work is held here and not by the
// screen, so that it goes on, and is still shown, when "Your music" is left and opened again.
import { File, Paths } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, FlatList, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AddResult, library, type PickedFile, type SkipReason } from '../library/library';
import { pickFiles } from '../library/pick';
import { reportProblem } from '../report';
import { Button } from './Button';
import { COLORS } from './colors';

type State =
  /** `failed`: the files could not be had or added. */
  | { step: 'none' | 'picking' | 'failed' }
  | { step: 'adding'; done: number; all: number; stop: AbortController }
  | { step: 'done'; result: AddResult };

const KEEP_AWAKE = 'adding';

/** What "Your music" shows, and a screen reader hears, when the files could not be had or added. */
export const ADDING_FAILED = 'The files couldn’t be added. Try again.';

const REASONS: Record<SkipReason, string> = {
  notMusic: 'Not an MP3, M4A, FLAC or WAV file',
  alreadyThere: 'Already in your music',
  noSpace: 'Not enough space on the phone',
  cantRead: 'The file couldn’t be read or copied',
};

let state: State = { step: 'none' };
const listeners = new Set<() => void>();

function tell(): void {
  for (const hear of listeners) hear();
}

function set(next: State): void {
  state = next;
  tell();
}

function subscribe(hear: () => void): () => void {
  listeners.add(hear);
  return () => {
    listeners.delete(hear);
  };
}

export const useAdding = (): State => useSyncExternalStore(subscribe, () => state);

// The library says that adding was cut short only at the start right after. The listener is told
// until they close the line, so a note on the phone says it: written before files are added, and
// deleted after. One that is found when nothing is being added was left by an app that ended.
const note = () => new File(Paths.document, 'adding-unfinished');
/** Whether the note is that of the adding that goes on, and of none that was cut short before. */
let ownNote = false;

function writeNote(): void {
  try {
    const file = note();
    ownNote = !file.exists;
    if (ownNote) file.writeSync('');
  } catch {
    reportProblem({ code: 'write-failed', format: 'other' });
  }
}

function deleteNote(): void {
  try {
    const file = note();
    if (file.exists) file.delete();
  } catch {
    reportProblem({ code: 'delete-failed', format: 'other' });
  }
  ownNote = false;
  tell();
}

export const useCutShort = (): boolean =>
  useSyncExternalStore(subscribe, () => !ownNote && note().exists);

export const closeCutShort = deleteNote;

const songs = (count: number) =>
  count === 0 ? 'no songs' : count === 1 ? '1 song' : `${count} songs`;
const headingOf = ({ cancelled }: AddResult) => (cancelled ? 'Adding cancelled' : 'Music added');
const addedOf = ({ added }: AddResult) => `Added ${songs(added.length)}.`;
const skippedOf = ({ skipped }: AddResult) =>
  skipped.length === 1 ? '1 file was skipped' : `${skipped.length} files were skipped`;

const awakeFailed = () => reportProblem({ code: 'awake-failed', format: 'other' });

async function add(files: readonly PickedFile[]): Promise<void> {
  const stop = new AbortController();
  set({ step: 'adding', done: 0, all: files.length, stop });
  writeNote();
  // Where the phone refuses, the screen may sleep, and the files are added all the same.
  await activateKeepAwakeAsync(KEEP_AWAKE).catch(awakeFailed);

  /** The tenths of the way that a screen reader has heard of. */
  let told = 0;
  try {
    const result = await library.add(files, {
      signal: stop.signal,
      onProgress(done, all) {
        set({ step: 'adding', done, all, stop });
        const tenths = Math.floor((done * 10) / all);
        // The end is said by what follows.
        if (tenths > told && done < all) {
          told = tenths;
          AccessibilityInfo.announceForAccessibility(`${done} of ${all} files, ${tenths * 10}%`);
        }
      },
    });
    set({ step: 'done', result });
    const skipped = result.skipped.length > 0 ? ` ${skippedOf(result)}.` : '';
    AccessibilityInfo.announceForAccessibility(
      `${headingOf(result)}. ${addedOf(result)}${skipped}`,
    );
  } finally {
    if (ownNote) deleteNote();
    await deactivateKeepAwake(KEEP_AWAKE).catch(awakeFailed);
  }
}

// The line comes without the focus moving to it, so it is also said.
function failed(): void {
  set({ step: 'failed' });
  AccessibilityInfo.announceForAccessibility(ADDING_FAILED);
}

/** "Add files": has them picked and adds them. Nothing while it is already at that. */
export async function addMusic(): Promise<void> {
  if (state.step !== 'none' && state.step !== 'failed') return;
  set({ step: 'picking' });
  let files: PickedFile[];
  try {
    files = await pickFiles();
  } catch {
    // The error's text can hold a file's name, so only a code goes on.
    reportProblem({ code: 'read-failed', format: 'other' });
    failed();
    return;
  }
  if (files.length === 0) {
    set({ step: 'none' });
    return;
  }
  try {
    await add(files);
  } catch {
    // What can fail for a file is answered or reported where it happens, so this one is a bug.
    reportProblem({ code: 'add-failed', format: 'other' });
    failed();
  }
}

/** Stops after the present file. */
function cancel(): void {
  if (state.step !== 'adding') return;
  state.stop.abort();
  set({ ...state });
}

/** "Done", once the end is read. */
export function closeAdding(): void {
  if (state.step !== 'adding' && state.step !== 'picking') set({ step: 'none' });
}

export function Adding() {
  const now = useAdding();
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  if (now.step !== 'adding' && now.step !== 'done') return null;

  const text = [styles.text, { color: colors.text }];
  const subtle = [styles.text, { color: colors.subtle }];
  const heading = (title: string) => (
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
      {title}
    </Text>
  );

  // All of it scrolls: at the largest text size the heading alone takes much of the screen.
  const header =
    now.step === 'adding' ? (
      <View style={styles.header}>
        {heading('Adding music')}
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Adding music"
          accessibilityValue={{ min: 0, max: now.all, now: now.done }}
        >
          <Text style={text}>
            {`${now.done} of ${now.all} ${now.all === 1 ? 'file' : 'files'}`}
          </Text>
        </View>
        <Button
          label={now.stop.signal.aborted ? 'Stopping after this file…' : 'Cancel'}
          disabled={now.stop.signal.aborted}
          onPress={cancel}
          testID="cancel-adding"
        />
      </View>
    ) : (
      <View style={styles.header}>
        {heading(headingOf(now.result))}
        <Text style={text}>{addedOf(now.result)}</Text>
        <Button label="Done" onPress={closeAdding} testID="close-adding" />
        {now.result.skipped.length > 0 && <Text style={text}>{`${skippedOf(now.result)}:`}</Text>}
      </View>
    );

  return (
    <SafeAreaView
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
      testID="adding"
    >
      <FlatList
        data={now.step === 'done' ? now.result.skipped : []}
        // Two picked files can have one name.
        keyExtractor={(_, place) => String(place)}
        ListHeaderComponent={header}
        renderItem={({ item: { name, reason } }) => (
          <View accessible style={styles.row} testID="skipped-file">
            <Text style={text}>{name}</Text>
            <Text style={subtle}>{REASONS[reason]}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { padding: 16, gap: 12 },
  heading: { fontSize: 28, fontWeight: 'bold' },
  text: { fontSize: 17 },
  row: { paddingHorizontal: 16, paddingVertical: 8 },
});
