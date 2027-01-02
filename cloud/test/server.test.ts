// Runs the real server code against a local, throwaway copy of R2.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import { unstable_startWorker } from "wrangler";

const PASSWORD = "test pässword 123";
const auth = { Authorization: `Bearer ${encodeURIComponent(PASSWORD)}` };
const bytes = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
const sha = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const id = `${sha(bytes)}.mp3`;
const info = (value: object) => ({ "X-Song-Info": encodeURIComponent(JSON.stringify(value)) });

let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
let base: string;
before(async () => {
  worker = await unstable_startWorker({
    config: "wrangler.jsonc",
    bindings: { PASSWORD: { type: "plain_text", value: PASSWORD } },
    dev: { persist: false, server: { port: 0 }, logLevel: "error", watch: false },
  });
  base = (await worker.url).origin;
});
after(() => worker.dispose());

const call = (path: string, init: RequestInit = {}) =>
  fetch(base + path, { ...init, headers: { ...auth, ...(init.headers as Record<string, string>) } });
const library = async () => (await (await call("/api/songs")).json()) as any;

test("refuses requests without the right password", async () => {
  assert.equal((await fetch(`${base}/api/songs`)).status, 401);
  assert.equal((await call("/api/songs", { headers: { Authorization: "Bearer nope" } })).status, 401);
  assert.equal((await fetch(`${base}/api/songs/${id}`, { method: "DELETE" })).status, 401);
  assert.equal((await fetch(`${base}/media/songs/${id}`)).status, 401);
  assert.equal((await fetch(`${base}/media/songs/${id}?t=wrong`)).status, 401);
});

test("stores a song with its details, including non-English text", async () => {
  const details = { title: "तुम ही हो", artist: "Björk & Co", album: "X", duration: 201.6, art: "" };
  const response = await call(`/api/songs/${id}`, { method: "PUT", body: bytes, headers: info(details) });
  assert.equal(response.status, 201);
  const { songs, cursor } = await library();
  assert.equal(cursor, null);
  assert.equal(songs.length, 1);
  assert.deepEqual(
    { ...songs[0], addedAt: 0 },
    { ...details, id, duration: 202, size: 5000, addedAt: 0 },
  );
});

test("rejects damaged, empty and unsupported uploads", async () => {
  const other = `${"0".repeat(64)}.mp3`;
  assert.equal((await call(`/api/songs/${other}`, { method: "PUT", body: bytes, headers: info({ title: "x" }) })).status, 422);
  assert.equal((await call(`/api/songs/${id}`, { method: "PUT", headers: info({ title: "x" }) })).status, 400);
  assert.equal((await call(`/api/songs/${id}`, { method: "PUT", body: bytes })).status, 400);
  assert.equal((await call(`/api/songs/${id.replace("mp3", "exe")}`, { method: "PUT", body: bytes })).status, 404);
  assert.equal((await library()).songs.length, 1);
});

test("streams whole files and ranges", async () => {
  const { mediaToken } = await library();
  const url = `${base}/media/songs/${id}?t=${mediaToken}`;
  const get = async (range?: string) => {
    const response = await fetch(url, { headers: range ? { Range: range } : {} });
    return { response, body: Buffer.from(await response.arrayBuffer()) };
  };

  const whole = await get();
  assert.equal(whole.response.status, 200);
  assert.equal(whole.response.headers.get("content-type"), "audio/mpeg");
  assert.ok(whole.body.equals(bytes));

  for (const [range, start, end] of [
    ["bytes=0-1", 0, 1],
    ["bytes=100-", 100, 4999],
    ["bytes=0-", 0, 4999],
    ["bytes=4990-9999", 4990, 4999],
    ["bytes=-10", 4990, 4999],
  ] as const) {
    const part = await get(range);
    assert.equal(part.response.status, 206, range);
    assert.equal(part.response.headers.get("content-range"), `bytes ${start}-${end}/5000`, range);
    assert.ok(part.body.equals(bytes.subarray(start, end + 1)), range);
  }
  assert.equal((await get("bytes=6000-")).response.status, 416);

  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.headers.get("content-length"), "5000");
});

test("edits details without touching the audio, then deletes", async () => {
  const before = (await library()).songs[0];
  const edited = await call(`/api/songs/${id}`, { method: "PATCH", body: JSON.stringify({ title: "New", artist: "" }) });
  assert.equal(edited.status, 200);
  const { songs, mediaToken } = await library();
  assert.deepEqual(songs[0], { ...before, title: "New", artist: "" });
  const audio = await fetch(`${base}/media/songs/${id}?t=${mediaToken}`);
  assert.ok(Buffer.from(await audio.arrayBuffer()).equals(bytes));
  assert.equal((await call(`/api/songs/${id}`, { method: "PATCH", body: JSON.stringify({ title: " " }) })).status, 400);

  assert.equal((await call(`/api/songs/${id}`, { method: "DELETE" })).status, 204);
  assert.equal((await library()).songs.length, 0);
  assert.equal((await fetch(`${base}/media/songs/${id}?t=${mediaToken}`)).status, 404);
});

test("stores and serves covers", async () => {
  const art = sha(bytes);
  assert.equal((await call(`/api/art/${art}`, { method: "PUT", body: bytes })).status, 204);
  const { mediaToken } = await library();
  const response = await fetch(`${base}/media/art/${art}?t=${mediaToken}`);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
});

test("keeps playlists, without losing any when several change at once", async () => {
  const put = (name: string, body: unknown) => call(`/api/playlists/${name}`, { method: "PUT", body: JSON.stringify(body) });
  const list = async () => ((await (await call("/api/playlists")).json()) as any).playlists;
  assert.equal((await fetch(`${base}/api/playlists`)).status, 401);
  assert.deepEqual(await list(), []);

  const other = `${"1".repeat(64)}.m4a`;
  const created: any = await (await put("gym", { name: " जिम ", songs: [id, other, id] })).json();
  assert.equal(created.name, "जिम");
  assert.deepEqual(created.songs, [id, other]);
  const changed: any = await (await put("gym", { name: "Gym", songs: [other] })).json();
  assert.equal(changed.createdAt, created.createdAt);
  assert.deepEqual(await list(), [changed]);

  assert.equal((await put("x", { name: " ", songs: [] })).status, 400);
  assert.equal((await put("x", { name: "X", songs: ["../secret"] })).status, 400);
  assert.equal((await put("x", { name: "X" })).status, 400);
  assert.equal((await put("Not%20ok", { name: "X", songs: [] })).status, 404);

  const results = await Promise.all(["a", "b", "c", "d"].map((name) => put(name, { name, songs: [] })));
  assert.deepEqual(results.map((response) => response.status), [200, 200, 200, 200]);
  assert.equal((await list()).length, 5);
  assert.equal((await call("/api/playlists/gym", { method: "DELETE" })).status, 204);
  assert.deepEqual((await list()).map((item: any) => item.id).sort(), ["a", "b", "c", "d"]);
  assert.equal((await library()).songs.length, 0, "playlists are not listed as songs");
});

test("lists libraries larger than one page", async () => {
  await Promise.all(
    Array.from({ length: 1005 }, async (_, i) => {
      const data = Buffer.from(`song ${i}`);
      const response = await call(`/api/songs/${sha(data)}.mp3`, { method: "PUT", body: data, headers: info({ title: `Song ${i}` }) });
      assert.equal(response.status, 201);
    }),
  );
  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: any = await (await call(`/api/songs${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`)).json();
    for (const song of page.songs) seen.add(song.id);
    cursor = page.cursor;
  } while (cursor);
  assert.equal(seen.size, 1005);
});
