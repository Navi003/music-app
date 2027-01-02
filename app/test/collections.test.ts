import assert from 'node:assert/strict';
import { test } from 'node:test';
import { albums, artists, moved, playlistCollection, search } from '../src/collections.ts';

const song = (id: string, artist: string, album: string, addedAt = 0) => ({
  id, title: id, artist, album, duration: 60, art: '', size: 1, addedAt,
});
const songs = [song('b', 'Beyoncé', 'Mix', 2), song('a', 'beyoncé ', 'mix', 1), song('c', 'Arijit', 'Mix', 3), song('d', '', '')];

test('groups albums and artists despite small differences in spelling', () => {
  const [mix, ...others] = albums(songs);
  assert.equal(others.length, 0);
  assert.equal(mix.detail, 'Various artists');
  assert.deepEqual(mix.songs.map((item) => item.id), ['a', 'b', 'c']);
  assert.deepEqual(artists(songs).map((item) => [item.name, item.songs.length]), [['Arijit', 1], ['Beyoncé', 2]]);
});

test('a playlist keeps its order and skips deleted songs', () => {
  const playlist = { id: 'x', name: 'X', songs: ['c', 'gone', 'a'], createdAt: 0, updatedAt: 0 };
  const collection = playlistCollection(playlist, new Map(songs.map((item) => [item.id, item])));
  assert.deepEqual(collection.songs.map((item) => item.id), ['c', 'a']);
  assert.equal(collection.detail, '2 songs');
});

test('search ignores accents, capitals and word order', () => {
  const names = ['Halo Beyoncé', 'तुम ही हो', 'Other'];
  assert.deepEqual(search(names, 'beyonce HALO', (name) => name), ['Halo Beyoncé']);
  assert.deepEqual(search(names, 'तुम', (name) => name), ['तुम ही हो']);
  assert.deepEqual(search(names, '  ', (name) => name), []);
});

test('moves an item up or down', () => {
  assert.deepEqual(moved(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(moved(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
});
