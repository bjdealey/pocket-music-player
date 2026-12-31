// "Your music": the listener's songs, with search, and the space they take (spec R3.10), and the
// app's two switches.
import { sortKey, type StoredSong } from '@pocket-music-player/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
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
        onPress={() => void addMusic()}
        testID="add-files"
      />
      {step === 'failed' && <Text style={text}>{ADDING_FAILED}</Text>}
      <Switches />
      {own && (
        <>
          <Text style={subtle}>{spaceText(songs)}</Text>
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
            <View accessible style={styles.row} testID="song-row">
              <Text style={text} testID="song-title">
                {song.title}
              </Text>
              <Text style={subtle}>{artist}</Text>
              {song.unplayable && <Text style={subtle}>Can&apos;t be played</Text>}
            </View>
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
  row: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 },
});
