// The private music server. It runs on Cloudflare Workers and keeps every song in one R2 bucket.
//
//   songs/<sha256>.<ext>   the audio file; title, artist and so on are stored as metadata on it
//   art/<sha256>           cover images (JPEG), shared by songs that have the same cover
//   state/playlists.json   every playlist, including the liked songs
//
// The website and the app send the password as a bearer token. Audio and cover links carry a
// token derived from the password instead, because players and lock screens can't send headers.

import type { Playlist } from "./playlist";
import type { Song } from "./song";

interface Env {
  BUCKET: R2Bucket;
  /** Set with `npx wrangler secret put PASSWORD`. */
  PASSWORD?: string;
}

const AUDIO_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  wav: "audio/wav",
};

// Cloudflare's free plan refuses larger requests before they reach this code.
const MAX_SONG_BYTES = 100_000_000;
const MAX_ART_BYTES = 2_000_000;
const MIN_PASSWORD_LENGTH = 12;
// R2 allows about 8 KB of metadata per file. Percent-encoding can turn one letter into 9 bytes.
const MAX_TEXT_LENGTH = 200;

const SONG_ID = /^([0-9a-f]{64})\.(mp3|m4a|aac|flac|wav)$/;
const ART_ID = /^[0-9a-f]{64}$/;
const PLAYLIST_ID = /^[a-z0-9-]{1,40}$/;

const PLAYLISTS_KEY = "state/playlists.json";
const MAX_PLAYLISTS = 500;
const MAX_PLAYLIST_SONGS = 10_000;
const MAX_PLAYLIST_NAME_LENGTH = 100;

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    let response: Response;
    try {
      response = await route(request, env);
    } catch (error) {
      if (error instanceof HttpError) {
        response = json({ error: error.message }, error.status);
      } else {
        console.error(error);
        response = json({ error: "Something went wrong on the server." }, 500);
      }
    }
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Robots-Tag", "noindex");
    return response;
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env): Promise<Response> {
  const password = env.PASSWORD ?? "";
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new HttpError(503, `Set a PASSWORD of at least ${MIN_PASSWORD_LENGTH} characters on the server first.`);
  }

  const url = new URL(request.url);
  const [area, kind, id = "", ...rest] = url.pathname.slice(1).split("/");
  if (rest.length > 0) throw new HttpError(404, "Not found.");
  const method = request.method;

  if (area === "media") {
    if (!(await sameText(url.searchParams.get("t") ?? "", await mediaToken(password)))) {
      throw new HttpError(401, "This link is no longer valid.");
    }
    if (method !== "GET" && method !== "HEAD") throw new HttpError(405, "Method not allowed.");
    if (kind === "songs" && SONG_ID.test(id)) return serveFile(request, env, `songs/${id}`);
    if (kind === "art" && ART_ID.test(id)) return serveFile(request, env, `art/${id}`);
    throw new HttpError(404, "Not found.");
  }

  const given = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? "";
  if (!(await sameText(given, encodeURIComponent(password)))) throw new HttpError(401, "Wrong password.");

  if (kind === "songs" && id === "" && method === "GET") {
    return listSongs(env, url.searchParams.get("cursor"), await mediaToken(password));
  }
  if (kind === "songs" && SONG_ID.test(id)) {
    if (method === "PUT") return putSong(request, env, id);
    if (method === "PATCH") return editSong(request, env, id);
    if (method === "DELETE") return deleteSong(env, id);
  }
  if (kind === "art" && ART_ID.test(id) && method === "PUT") return putArt(request, env, id);
  if (kind === "playlists" && id === "" && method === "GET") {
    return json({ playlists: (await readPlaylists(env)).playlists });
  }
  if (kind === "playlists" && PLAYLIST_ID.test(id)) {
    if (method === "PUT") return putPlaylist(request, env, id);
    if (method === "DELETE") return deletePlaylist(env, id);
  }
  throw new HttpError(404, "Not found.");
}

// ---------------------------------------------------------------- songs

/** One page of the library. Callers repeat with `cursor` until it comes back null. */
async function listSongs(env: Env, cursor: string | null, token: string): Promise<Response> {
  const page = await env.BUCKET.list({
    prefix: "songs/",
    include: ["customMetadata"],
    cursor: cursor ?? undefined,
  });
  return json({
    songs: page.objects.map(toSong),
    cursor: page.truncated ? page.cursor : null,
    mediaToken: token,
  });
}

async function putSong(request: Request, env: Env, id: string): Promise<Response> {
  checkSize(request, MAX_SONG_BYTES, "Songs can be up to 100 MB.");
  let info: unknown;
  try {
    info = JSON.parse(decodeURIComponent(request.headers.get("X-Song-Info") ?? ""));
  } catch {
    throw new HttpError(400, "The song details are missing or damaged.");
  }
  const [, sha256, ext] = SONG_ID.exec(id)!;
  const object = await putChecked(env, `songs/${id}`, request.body!, sha256, {
    httpMetadata: { contentType: AUDIO_TYPES[ext] },
    customMetadata: toMetadata(info, Date.now()),
  });
  return json(toSong(object), 201);
}

/** R2 can't change metadata in place, so this writes the file again with the new details. */
async function editSong(request: Request, env: Env, id: string): Promise<Response> {
  const changes = await request.json<Record<string, unknown>>().catch(() => null);
  if (typeof changes !== "object" || changes === null) throw new HttpError(400, "Send the new details as JSON.");

  const current = await env.BUCKET.get(`songs/${id}`);
  if (!current) throw new HttpError(404, "That song is no longer in your library.");
  const song = toSong(current);
  const updated = await env.BUCKET.put(current.key, current.body, {
    httpMetadata: current.httpMetadata,
    customMetadata: toMetadata(
      {
        ...song,
        title: changes.title ?? song.title,
        artist: changes.artist ?? song.artist,
        album: changes.album ?? song.album,
      },
      song.addedAt,
    ),
  });
  return json(toSong(updated));
}

/** Covers stay behind: other songs may use them, and they are only a few KB each. */
async function deleteSong(env: Env, id: string): Promise<Response> {
  await env.BUCKET.delete(`songs/${id}`);
  return new Response(null, { status: 204 });
}

async function putArt(request: Request, env: Env, id: string): Promise<Response> {
  checkSize(request, MAX_ART_BYTES, "That cover image is too large.");
  await putChecked(env, `art/${id}`, request.body!, id, { httpMetadata: { contentType: "image/jpeg" } });
  return new Response(null, { status: 204 });
}

function checkSize(request: Request, max: number, message: string): void {
  const size = Number(request.headers.get("Content-Length"));
  if (!request.body || !size) throw new HttpError(400, "The file is empty.");
  if (size > max) throw new HttpError(413, message);
}

/** Stores a file only if its contents match its SHA-256, so a broken upload never replaces anything. */
async function putChecked(
  env: Env,
  key: string,
  body: ReadableStream,
  sha256: string,
  options: R2PutOptions,
): Promise<R2Object> {
  try {
    return await env.BUCKET.put(key, body, { ...options, sha256 });
  } catch (error) {
    if (/\(10037\)|checksum|SHA-256/i.test(String(error))) {
      throw new HttpError(422, "The file was damaged on the way. Try again.");
    }
    throw error;
  }
}

// ---------------------------------------------------------------- playlists

async function readPlaylists(env: Env): Promise<{ playlists: Playlist[]; etag: string | null }> {
  const object = await env.BUCKET.get(PLAYLISTS_KEY);
  return object ? { playlists: await object.json<Playlist[]>(), etag: object.etag } : { playlists: [], etag: null };
}

/** Writes only if nobody else changed the file since it was read, and starts over if they did. */
async function changePlaylists(env: Env, change: (playlists: Playlist[]) => Playlist[]): Promise<void> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const { playlists, etag } = await readPlaylists(env);
    const saved = await env.BUCKET.put(PLAYLISTS_KEY, JSON.stringify(change(playlists)), {
      httpMetadata: { contentType: "application/json" },
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: "*" },
    });
    if (saved) return;
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 50 * (attempt + 1)));
  }
  throw new HttpError(409, "Your playlists were being changed somewhere else. Try again.");
}

/** Creates the playlist, or replaces its name and songs. */
async function putPlaylist(request: Request, env: Env, id: string): Promise<Response> {
  const given = await request.json<Record<string, unknown>>().catch(() => null);
  const name = typeof given?.name === "string" ? [...given.name.trim()].slice(0, MAX_PLAYLIST_NAME_LENGTH).join("") : "";
  if (!name) throw new HttpError(400, "A playlist needs a name.");
  const songs = given?.songs;
  if (!Array.isArray(songs) || !songs.every((song) => typeof song === "string" && SONG_ID.test(song))) {
    throw new HttpError(400, "The list of songs is missing or damaged.");
  }
  if (songs.length > MAX_PLAYLIST_SONGS) throw new HttpError(400, "That playlist is too long.");

  const now = Date.now();
  let playlist: Playlist = { id, name, songs: [...new Set(songs)], createdAt: now, updatedAt: now };
  await changePlaylists(env, (playlists) => {
    const index = playlists.findIndex((item) => item.id === id);
    if (index < 0) {
      if (playlists.length >= MAX_PLAYLISTS) throw new HttpError(400, "You have too many playlists.");
      return [...playlists, playlist];
    }
    playlist = { ...playlist, createdAt: playlists[index].createdAt };
    return playlists.with(index, playlist);
  });
  return json(playlist);
}

async function deletePlaylist(env: Env, id: string): Promise<Response> {
  await changePlaylists(env, (playlists) => playlists.filter((item) => item.id !== id));
  return new Response(null, { status: 204 });
}

// ---------------------------------------------------------------- metadata

function toMetadata(info: unknown, addedAt: number): Record<string, string> {
  const fields = (typeof info === "object" && info !== null ? info : {}) as Record<string, unknown>;
  const text = (name: string) =>
    typeof fields[name] === "string"
      ? encodeURIComponent([...fields[name].trim()].slice(0, MAX_TEXT_LENGTH).join("").toWellFormed())
      : "";
  const duration = Number(fields.duration);
  const title = text("title");
  if (!title) throw new HttpError(400, "A song needs a title.");
  return {
    title,
    artist: text("artist"),
    album: text("album"),
    duration: String(Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0),
    art: typeof fields.art === "string" && ART_ID.test(fields.art) ? fields.art : "",
    added: String(addedAt),
  };
}

function toSong(object: R2Object): Song {
  const id = object.key.slice("songs/".length);
  const meta = object.customMetadata ?? {};
  return {
    id,
    // Files put into the bucket by hand have no metadata.
    title: decodeURIComponent(meta.title ?? "") || id,
    artist: decodeURIComponent(meta.artist ?? ""),
    album: decodeURIComponent(meta.album ?? ""),
    duration: Number(meta.duration ?? 0),
    art: meta.art ?? "",
    size: object.size,
    addedAt: Number(meta.added ?? object.uploaded.getTime()),
  };
}

// ---------------------------------------------------------------- playback

/** Players ask for songs in pieces (HTTP ranges), which is what makes seeking work. */
async function serveFile(request: Request, env: Env, key: string): Promise<Response> {
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    // The name is a hash of the contents, so a file never changes under the same link.
    "Cache-Control": "private, max-age=31536000, immutable",
  });

  if (request.method === "HEAD") {
    const object = await env.BUCKET.head(key);
    if (!object) throw new HttpError(404, "Not found.");
    object.writeHttpMetadata(headers);
    headers.set("Content-Length", String(object.size));
    return new Response(null, { headers });
  }

  const range = /^bytes=(?:(\d+)-\d*|-\d+)$/.exec(request.headers.get("Range") ?? "");
  const outside = new HttpError(416, "That part of the file doesn't exist.");
  let object: R2ObjectBody | null;
  try {
    object = await env.BUCKET.get(key, range ? { range: request.headers } : {});
  } catch (error) {
    throw String(error).includes("(10039)") ? outside : error;
  }
  if (!object) throw new HttpError(404, "Not found.");
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);

  if (!range || !object.range) {
    headers.set("Content-Length", String(object.size));
    return new Response(object.body, { headers });
  }
  // The local simulator sends the whole file here where the real R2 throws the error above.
  if (Number(range[1] ?? 0) >= object.size) {
    await object.body.cancel();
    throw outside;
  }
  const { start, length } = resolveRange(object.range, object.size);
  headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${object.size}`);
  headers.set("Content-Length", String(length));
  return new Response(object.body, { status: 206, headers });
}

function resolveRange(range: R2Range, size: number): { start: number; length: number } {
  const { offset, length, suffix } = range as { offset?: number; length?: number; suffix?: number };
  if (suffix !== undefined) return { start: Math.max(0, size - suffix), length: Math.min(suffix, size) };
  const start = offset ?? 0;
  return { start, length: Math.min(length ?? size - start, size - start) };
}

// ---------------------------------------------------------------- password

/** Changing the password also changes this, which switches off every old link. */
async function mediaToken(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode("media links v1"));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Compares without revealing, through timing, how much of the text was right. */
async function sameText(a: string, b: string): Promise<boolean> {
  const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const [first, second] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(first, second);
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
