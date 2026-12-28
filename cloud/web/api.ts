import type { Song } from "../src/song.ts";
export type { Song };

const STORAGE_KEY = "music-password";
let password = localStorage.getItem(STORAGE_KEY) ?? "";
let mediaToken = "";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function setPassword(value: string): void {
  password = value;
  if (value) localStorage.setItem(STORAGE_KEY, value);
  else localStorage.removeItem(STORAGE_KEY);
}
export const hasPassword = () => password !== "";

const authorization = () => `Bearer ${encodeURIComponent(password)}`;
const NO_CONNECTION = "Can't reach the server. Check your internet connection and try again.";

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, { ...init, headers: { Authorization: authorization() } });
  } catch {
    throw new ApiError(0, NO_CONNECTION);
  }
  if (!response.ok) throw new ApiError(response.status, await errorText(response.text()));
  return response;
}

async function errorText(body: Promise<string>): Promise<string> {
  try {
    return JSON.parse(await body).error;
  } catch {
    return "The server didn't answer properly. Try again in a moment.";
  }
}

export async function listSongs(): Promise<Song[]> {
  const songs: Song[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const page = await (await call(`songs${query}`)).json();
    songs.push(...page.songs);
    mediaToken = page.mediaToken;
    cursor = page.cursor;
  } while (cursor);
  return songs;
}

export const editSong = async (id: string, changes: Pick<Song, "title" | "artist" | "album">): Promise<Song> =>
  (await call(`songs/${id}`, { method: "PATCH", body: JSON.stringify(changes) })).json();

export const deleteSong = (id: string) => call(`songs/${id}`, { method: "DELETE" });

export const putArt = (id: string, image: Blob) => call(`art/${id}`, { method: "PUT", body: image });

/** Uses XMLHttpRequest because fetch can't report upload progress. */
export function putSong(id: string, file: File, info: object, onProgress: (bytes: number) => void): Promise<Song> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", `/api/songs/${id}`);
    request.setRequestHeader("Authorization", authorization());
    request.setRequestHeader("X-Song-Info", encodeURIComponent(JSON.stringify(info)));
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onerror = () => reject(new ApiError(0, NO_CONNECTION));
    request.onload = async () => {
      if (request.status === 201) resolve(JSON.parse(request.responseText));
      else reject(new ApiError(request.status, await errorText(Promise.resolve(request.responseText))));
    };
    request.send(file);
  });
}

export const songUrl = (song: Song) => `/media/songs/${song.id}?t=${mediaToken}`;
export const artUrl = (song: Song) => (song.art ? `/media/art/${song.art}?t=${mediaToken}` : "");
