import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Engine, SONGS_AHEAD } from '../src/engine.ts';
import { cleanAddress } from '../src/server.ts';

const library = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `s${i}`, title: `Song ${i}`, artist: '', album: '', duration: 100, art: '', size: 1, addedAt: i,
  }));

/** Behaves like the native playlist, as far as the engine can tell. */
class FakePlaylist {
  uris: string[]; loop: string; at = 0; playing = false; destroyed = false; title = '';
  handlers: Record<string, (event: any) => void> = {};
  constructor(options: any) {
    this.uris = options.sources.map((source: any) => source.uri);
    this.loop = options.loop;
  }
  addListener(name: string, handler: any) {
    this.handlers[name] = handler;
    return { remove: () => delete this.handlers[name] };
  }
  play() { this.playing = true; }
  pause() { this.playing = false; }
  destroy() { this.destroyed = true; }
  add(source: any) { this.uris.push(source.uri); }
  remove(i: number) { assert.ok(i > this.at, 'only upcoming songs are removed'); this.uris.splice(i, 1); }
  skipTo(i: number) { this.move(i); }
  async seekTo() {}
  setActiveForLockScreen(_: boolean, info: any) { this.title = info.title; }
  updateLockScreenMetadata(info: any) { this.title = info.title; }
  move(i: number) {
    const previousIndex = this.at;
    this.at = i;
    this.handlers.trackChanged?.({ previousIndex, currentIndex: i });
  }
  status(changes: object = {}) {
    this.handlers.playlistStatusUpdate?.({
      currentIndex: this.at, playing: this.playing, isLoaded: true, isBuffering: false, currentTime: 1, duration: 100, didJustFinish: false, ...changes,
    });
  }
}

function setup(count: number) {
  const songs = library(count);
  const made: FakePlaylist[] = [];
  const engine = new Engine({
    createPlaylist: (options) => { made.push(new FakePlaylist(options)); return made.at(-1) as any; },
    songUrl: (song) => song.id,
    artUrl: () => undefined,
  });
  return { songs, engine, native: () => made.at(-1)!, made };
}

test('hands over a few songs at a time and keeps topping up to the end', () => {
  const { songs, engine, native } = setup(100);
  engine.play(songs, songs[10]);
  assert.equal(native().uris.length, SONGS_AHEAD + 1);
  assert.equal(native().uris[0], 's10');
  for (let i = 1; i < 90; i++) native().move(i);
  assert.equal(engine.state.song!.id, 's99');
  assert.equal(native().title, 'Song 99');
  assert.deepEqual(native().uris, songs.slice(10).map((song) => song.id));
  native().playing = false;
  native().status({ didJustFinish: true });
  assert.equal(engine.state.playing, false);
  engine.toggle();
  assert.equal(engine.state.song!.id, 's0');
  assert.equal(native().playing, true);
  engine.stop();
});

test('repeat all goes round, and turning it off stops at the end again', () => {
  const { songs, engine, native } = setup(3);
  engine.play(songs, songs[1]);
  assert.deepEqual(native().uris, ['s1', 's2']);
  engine.setRepeat('all');
  assert.deepEqual(native().uris.slice(0, 6), ['s1', 's2', 's0', 's1', 's2', 's0']);
  native().move(2);
  engine.setRepeat('one');
  assert.equal(native().loop, 'single');
  engine.setRepeat('off');
  assert.equal(native().loop, 'none');
  assert.deepEqual(native().uris, ['s1', 's2', 's0', 's1', 's2']);
  engine.stop();
});

test('shuffle keeps the current song, plays every song once, and can be undone', () => {
  const { songs, engine, native, made } = setup(20);
  engine.play(songs, songs[5]);
  native().move(1);
  engine.setShuffle(true);
  assert.equal(made.length, 1, 'the music is not interrupted');
  assert.equal(engine.state.song!.id, 's6');
  const upcoming = native().uris.slice(1);
  assert.equal(new Set(upcoming).size, 20);
  engine.setShuffle(false);
  assert.deepEqual(native().uris.slice(1), songs.slice(6).map((song) => song.id));
  engine.stop();
});

test('stays "playing" while a song loads, and follows the lock screen', () => {
  const { songs, engine, native } = setup(3);
  engine.play(songs, songs[0]);
  native().status({ playing: false, isLoaded: false });
  assert.equal(engine.state.playing, true);
  assert.equal(engine.state.buffering, true);
  native().status({ playing: true });
  assert.equal(engine.state.buffering, false);
  native().status({ playing: false });
  assert.equal(engine.state.playing, false);
  engine.stop();
});

test('previous restarts the song first, then goes back', () => {
  const { songs, engine, native } = setup(5);
  engine.play(songs, songs[0]);
  engine.next();
  native().status({ currentTime: 40 });
  engine.previous();
  assert.equal(engine.state.song!.id, 's1');
  engine.previous();
  assert.equal(engine.state.song!.id, 's0');
  engine.stop();
});

test('a new choice silences the old playlist, and a failed song can be retried', () => {
  const { songs, engine, native, made } = setup(5);
  engine.play(songs, songs[0]);
  engine.play(songs, songs[3]);
  assert.ok(made[0].destroyed && !made[0].playing);
  native().status({ error: { message: 'network' } });
  assert.ok(engine.state.error);
  engine.toggle();
  assert.equal(made.length, 3);
  assert.equal(engine.state.song!.id, 's3');
  assert.equal(engine.state.error, '');
  engine.stop();
});

test('tidies the server address', () => {
  assert.equal(cleanAddress(' My-Music.me.workers.dev/ '), 'https://my-music.me.workers.dev');
  assert.equal(cleanAddress('https://a.dev/library?x'), 'https://a.dev');
  assert.equal(cleanAddress('hello'), null);
});

test('queued songs play first, survive shuffle, and the list goes on where it was', () => {
  const { songs, engine, native, made } = setup(10);
  engine.play(songs, songs[2], 'Road trip');
  engine.addToQueue(songs[8]);
  engine.addToQueue(songs[9]);
  engine.playNext(songs[0]);
  assert.equal(made.length, 1, 'the music is not interrupted');
  assert.deepEqual(native().uris.slice(0, 6), ['s2', 's0', 's8', 's9', 's3', 's4']);
  assert.deepEqual(engine.state.upcoming.map((item) => item.song.id), native().uris.slice(1));
  assert.equal(engine.state.from, 'Road trip');

  native().move(1);
  engine.setShuffle(true);
  assert.deepEqual(native().uris.slice(1, 4), ['s0', 's8', 's9']);
  engine.setShuffle(false);
  assert.deepEqual(native().uris.slice(1, 6), ['s0', 's8', 's9', 's3', 's4']);

  engine.play(songs, songs[5]);
  assert.deepEqual(native().uris.slice(0, 4), ['s5', 's8', 's9', 's6']);
  engine.removeUpcoming(0);
  engine.clearQueue();
  assert.deepEqual(native().uris, ['s5', 's6', 's7', 's8', 's9']);
  engine.skipToUpcoming(1);
  assert.equal(engine.state.song!.id, 's7');
  engine.stop();
});

test('previous reaches songs before the one the music was started with', () => {
  const { songs, engine, native } = setup(5);
  engine.play(songs, songs[3]);
  engine.previous();
  assert.equal(engine.state.song!.id, 's2');
  assert.deepEqual(native().uris, ['s2', 's3', 's4']);
  engine.stop();
});

test('queueing with nothing playing starts the song', () => {
  const { songs, engine } = setup(3);
  engine.addToQueue(songs[1]);
  assert.equal(engine.state.song!.id, 's1');
  engine.stop();
});
