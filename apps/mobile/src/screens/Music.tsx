// "Your music": the listener's songs, with search, the space they take, and removing them, one or
// all, after a question (spec R3.10), and the app's two switches.
import { type SongId, sortKey, type StoredSong } from '@pocket-music-player/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { library } from '../library/library';
import { sizeText } from '../library/size';
import { canRehearse, rehearseFailedStart } from '../page/rehearsal';
import { About, BuildEnds } from './About';
import { Adding, ADDING_FAILED, addMusic, closeCutShort, useAdding, useCutShort } from './Adding';
import { Button } from './Button';
import { COLORS } from './colors';
import { Switches } from './Switches';

/** Without case and accents, for search. */
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** The songs in the order of the player's "Songs" menu, each with what search looks in. */
function rowsOf(songs: readonly StoredSong[]) {
  return songs
    .map((song) => {
      const artist = song.artist || 'Unknown Artist';
      const looked = [song.title, artist, song.album].map(fold);
      return { song, artist, looked, key: sortKey(song.title) };
    })
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

function spaceText(songs: readonly StoredSong[]): string {
  const size = sizeText(songs.reduce((sum, { bytes }) => sum + bytes, 0));
  return songs.length === 1 ? `1 song takes ${size}` : `${songs.length} songs take ${size}`;
}

// The player lies under this screen, unless the app was opened at this route.
const close = () => router.dismissTo('/');

async function remove(ids: ReadonlySet<SongId>) {
  if (!(await library.remove(ids))) {
    Alert.alert('Not removed', 'The phone could not save the change. Try again.');
  }
}

function askToRemove(question: string, message: string, ids: ReadonlySet<SongId>) {
  Alert.alert(
    question,
    message,
    [
      { text: 'Cancel', style: 'cancel' },
      // `remove` never rejects for a file: the library answers false, and reports what failed.
      { text: 'Remove', style: 'destructive', onPress: () => void remove(ids) },
    ],
    // So that Android's Back closes it, as Cancel does.
    { cancelable: true },
  );
}

const askToRemoveSong = ({ id, title }: StoredSong) =>
  askToRemove(
    `Remove “${title}”?`,
    'The app’s copy is deleted from this phone. The file you added it from is not touched.',
    new Set([id]),
  );

/** How "Remove all" names the songs. */
const allText = (count: number) =>
  count === 1 ? 'Remove all (1 song)' : `Remove all ${count} songs`;

const askToRemoveAll = (songs: readonly StoredSong[]) =>
  askToRemove(
    `${allText(songs.length)}?`,
    'The app’s copies are deleted from this phone. The files you added them from are not touched.',
    new Set(songs.map(({ id }) => id)),
  );

type Colors = (typeof COLORS)['light'];

const ROW_ACTIONS = [{ name: 'remove', label: 'Remove' }];

/**
 * A screen reader takes the row for one thing, so Remove is also an action of it: the button inside
 * can't be reached on its own on iPhone.
 */
function SongRow({ song, artist, colors }: { song: StoredSong; artist: string; colors: Colors }) {
  const unplayable = song.unplayable ? "Can't be played" : undefined;
  const subtle = [styles.text, { color: colors.subtle }];
  return (
    <View
      accessible
      accessibilityLabel={[song.title, artist, unplayable].filter(Boolean).join(', ')}
      accessibilityActions={ROW_ACTIONS}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'remove') askToRemoveSong(song);
      }}
      style={styles.row}
      testID="song-row"
    >
      <View style={styles.about}>
        <Text style={[styles.text, { color: colors.text }]} testID="song-title">
          {song.title}
        </Text>
        <Text style={subtle}>{artist}</Text>
        {unplayable && <Text style={subtle}>{unplayable}</Text>}
      </View>
      <Button
        label="Remove"
        accessibilityLabel={`Remove ${song.title}`}
        onPress={() => askToRemoveSong(song)}
      />
    </View>
  );
}

/** Of a preview build: the player fails to start, and is shown. */
function rehearse() {
  rehearseFailedStart();
  close();
}

export function Music() {
  const songs = useSyncExternalStore(library.subscribe, library.songs);
  // Until the library is read, no songs does not mean that there are none.
  const [read, setRead] = useState(false);
  const [query, setQuery] = useState('');
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const rows = useMemo(() => rowsOf(songs), [songs]);
  const wanted = fold(query.trim());
  const found = wanted ? rows.filter((row) => row.looked.some((t) => t.includes(wanted))) : rows;
  const own = songs.length > 0;
  const { step } = useAdding();
  const covered = step === 'adding' || step === 'done';
  const cutShort = useCutShort();

  useEffect(() => {
    // `start` never rejects for a file: the library reports a start that fails.
    void library.start().then(() => setRead(library.isRead()));
  }, []);

  const text = [styles.text, { color: colors.text }];
  const subtle = [styles.text, { color: colors.subtle }];

  // All but the way back scrolls with the rows: at the largest text size it would fill the screen.
  const header = (
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
        Your music
      </Text>
      <BuildEnds />
      {cutShort && (
        <View style={styles.cutShort}>
          <Text style={text}>
            Adding music was cut short when the app closed. What was added before that is here.
          </Text>
          <Button
            label="Close"
            accessibilityLabel="Close the note that adding was cut short"
            onPress={closeCutShort}
          />
        </View>
      )}
      <Button
        label="Add files"
        disabled={step === 'picking'}
        // Never rejects: it reports what fails, and the screen says so.
        onPress={() => void addMusic()}
        testID="add-files"
      />
      {step === 'failed' && <Text style={text}>{ADDING_FAILED}</Text>}
      <Switches />
      {own && (
        <>
          <Text style={subtle}>{spaceText(songs)}</Text>
          <Button label={allText(songs.length)} onPress={() => askToRemoveAll(songs)} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={colors.subtle}
            accessibilityLabel="Search your music"
            accessibilityRole="search"
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.search, { color: colors.text, backgroundColor: colors.surface }]}
          />
        </>
      )}
    </View>
  );

  return (
    <View style={styles.fill}>
      <SafeAreaView
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        style={[styles.fill, { backgroundColor: colors.background }]}
        testID="music"
      >
        <Pressable
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          testID="close-music"
        >
          <Text style={text}>Back to player</Text>
        </Pressable>
        <FlatList
          data={found}
          keyExtractor={({ song }) => song.id}
          ListHeaderComponent={header}
          ListFooterComponent={
            <>
              <About />
              {canRehearse() && (
                <View style={styles.rehearsal}>
                  <Button
                    label="Rehearse a failed start"
                    onPress={rehearse}
                    testID="rehearse-failed-start"
                  />
                </View>
              )}
            </>
          }
          ListEmptyComponent={
            own ? (
              <Text style={[subtle, styles.note]}>No songs found</Text>
            ) : read ? (
              <Text style={[text, styles.note]}>
                You haven’t added any music yet. The invented songs play until you add some.
              </Text>
            ) : undefined
          }
          renderItem={({ item: { song, artist } }) => (
            <SongRow song={song} artist={artist} colors={colors} />
          )}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        />
      </SafeAreaView>
      <Adding />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pressed: { opacity: 0.6 },
  header: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  heading: { fontSize: 28, fontWeight: 'bold' },
  text: { fontSize: 17 },
  search: {
    fontSize: 17,
    minHeight: 48,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  note: { paddingHorizontal: 16 },
  cutShort: { gap: 8 },
  rehearsal: { paddingHorizontal: 16, paddingBottom: 16 },
  // At large text sizes the button goes under the song, so that no word is broken.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  about: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
});
