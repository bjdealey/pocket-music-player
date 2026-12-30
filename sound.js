// Plays streamed previews where a song has one, a small made-up tune where it does not, and the noises of the case.
import { SHOWN } from './generation.js?v=765aa2e26e';
import { noisesOf, samplesOf } from './noises.js?v=765aa2e26e';

const SCALE = [0, 2, 4, 7, 9];
const CHORDS = [0, 9, 5, 7];
const AHEAD_SECONDS = 5; // hidden tabs only wake once a second, and a phone may need a few to load another model
const DRIFT_SECONDS = 0.25;
const PREVIEW_DRIFT_SECONDS = 0.5;

function seedOf(text) {
  let seed = 7;
  for (const letter of text) seed = (seed * 31 + letter.codePointAt(0)) >>> 0;
  return seed;
}

const scramble = (n) => {
  const mixed = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  return (mixed ^ (mixed >>> 12)) >>> 0;
};
const pitch = (semitones) => 110 * 2 ** (semitones / 12);

export function tuneOf(song) {
  const seed = seedOf(song.artist + song.title);
  return { seed, key: seed % 12, stepSeconds: 60 / (84 + (seed % 48)) / 2 };
}

// The notes that start on one eighth-note step. The same song and step always give the same notes.
export function notesAt({ seed, key }, step) {
  const bar = Math.floor(step / 8);
  const chord = key + CHORDS[(bar + seed) % CHORDS.length];
  const notes = [];
  if (step % 8 === 0) {
    notes.push({ hz: pitch(chord - 12), steps: 7, level: 0.3, wave: 'sine' });
    for (const third of [12, 19]) notes.push({ hz: pitch(chord + third), steps: 8, level: 0.07, wave: 'triangle' });
  }
  const roll = scramble(seed + (step % 32) + 1009 * (Math.floor(bar / 4) % 3));
  if (roll % 5 < 3) notes.push({ hz: pitch(key + 24 + SCALE[(roll >>> 8) % 5]), steps: 1 + ((roll >>> 16) % 2), level: 0.15, wave: 'triangle' });
  return notes;
}

export function createSound() {
  let context, music;
  let playing = null; // the current unbroken stretch of one song
  let clicksHeard = 0;
  let isSpotify = false; // its audio may not be mixed with other sound
  let noises = noisesOf(SHOWN);
  let buffers = {};
  const isDown = {}; // the parts that are pressed, switched on or plugged in
  let previewSong = null;
  let hasDrifted = false;
  const preview = typeof Audio === 'undefined' ? null : new Audio();
  preview?.addEventListener('durationchange', () => {
    if (Number.isFinite(preview.duration)) previewSong.seconds = preview.duration;
  });
  // Offline, or gone from the server: the generated tune takes over.
  preview?.addEventListener('error', () => { previewSong.preview = null; });

  // Returns true while the preview should play but has not loaded far enough.
  function updatePreview(song, seconds, audible, volume) {
    if (!song?.preview) {
      preview.pause();
      return false;
    }
    if (previewSong !== song) {
      previewSong = song;
      preview.src = song.preview;
    }
    preview.volume = volume;
    if (!audible) {
      preview.pause();
      return false;
    }
    // While a script runs, browsers do not move currentTime on, so after a long one a song that plays seems late. It jumps only if a new look says the same.
    const drifts = Math.abs(preview.currentTime - seconds) > PREVIEW_DRIFT_SECONDS;
    if (drifts && !preview.paused && !hasDrifted) setTimeout(() => { hasDrifted = true; });
    else {
      if (drifts) preview.currentTime = seconds;
      hasDrifted = false;
    }
    if (preview.readyState < HTMLMediaElement.HAVE_FUTURE_DATA && !preview.ended) return true;
    if (preview.paused && !preview.ended) preview.play().catch(() => {}); // refused until the first click or key press
    return false;
  }

  function stop() {
    if (!playing) return;
    const { output } = playing;
    output.gain.setTargetAtTime(0, context.currentTime, 0.01);
    setTimeout(() => output.disconnect(), 100);
    playing = null;
  }

  function play(song, seconds) {
    const output = new GainNode(context);
    output.connect(music);
    const tune = tuneOf(song);
    playing = { song, tune, output, startedAt: context.currentTime - seconds, step: Math.ceil(seconds / tune.stepSeconds) };
  }

  function schedule() {
    const { song, tune, output, startedAt } = playing;
    const until = Math.min(context.currentTime - startedAt + AHEAD_SECONDS, song.seconds);
    for (; playing.step * tune.stepSeconds < until; playing.step++) {
      const at = Math.max(startedAt + playing.step * tune.stepSeconds, context.currentTime);
      for (const { hz, steps, level, wave } of notesAt(tune, playing.step)) {
        const end = at + steps * tune.stepSeconds;
        const note = new OscillatorNode(context, { type: wave, frequency: hz });
        const shape = new GainNode(context, { gain: 0 });
        shape.gain.setValueAtTime(0, at);
        shape.gain.linearRampToValueAtTime(level, at + 0.015);
        shape.gain.exponentialRampToValueAtTime(0.001, end);
        note.connect(shape).connect(output);
        note.start(at);
        note.stop(end);
      }
    }
  }

  // The noises come from the case, so the volume does not affect them.
  function make(name) {
    if (!context || isSpotify || !noises[name]) return;
    if (!buffers[name]) {
      const samples = samplesOf(noises[name], context.sampleRate);
      buffers[name] = new AudioBuffer({ length: samples.length, sampleRate: context.sampleRate });
      buffers[name].copyToChannel(samples, 0);
    }
    const source = new AudioBufferSourceNode(context, { buffer: buffers[name] });
    source.connect(context.destination);
    source.start();
  }

  return {
    // The model shown is another one now. This may be told by modules that have loaded again since, so it is named.
    changeCase(model) {
      [noises, buffers] = [noisesOf(model), {}];
    },
    // Browsers allow sound only after a click or key press, so call this from one.
    unlock() {
      if (!context) {
        context = new AudioContext();
        music = new GainNode(context, { gain: 0 });
        music.connect(context.destination);
      }
      if (context.state !== 'running') context.resume();
    },
    // Tells where a moving part is now: a button, "hold", "cable" or "earphones". It makes its noise when that has changed.
    touch(part, down) {
      if (Boolean(isDown[part]) === down) return;
      isDown[part] = down;
      if (part === 'hold') make('hold');
      else if (part === 'cable' || part === 'earphones') make(part + (down ? 'In' : 'Out'));
      else make(part + (down ? 'Down' : 'Up'));
    },
    // Returns true when the song has to wait for its preview to load.
    update({ song, seconds, audible, volume, clicks }) {
      const loudness = (volume / 100) ** 2;
      const loading = updatePreview(song, seconds, audible, loudness);
      const tuneAudible = audible && !song.preview && !song.uri; // spotify.js plays songs with a uri
      isSpotify = Boolean(audible && song.uri);
      if (context?.state === 'running') {
        if (clicks > clicksHeard) make('click');
        music.gain.setTargetAtTime(loudness, context.currentTime, 0.02);
        const drifted = playing && Math.abs(context.currentTime - playing.startedAt - seconds) > DRIFT_SECONDS;
        if (!tuneAudible || playing?.song !== song || drifted) stop();
        if (tuneAudible) {
          if (!playing) play(song, seconds);
          schedule();
        }
      }
      clicksHeard = clicks;
      return loading;
    },
  };
}
