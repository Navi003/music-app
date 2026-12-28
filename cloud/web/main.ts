import * as api from "./api.ts";
import type { Song } from "./api.ts";
import { droppedFiles, Uploader, type UploadState } from "./upload.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const player = $<HTMLAudioElement>("player");

let songs = new Map<string, Song>();
let playingId = "";
const rows = new Map<string, HTMLLIElement>();

// ---------------------------------------------------------------- sign in

async function openLibrary(): Promise<void> {
  try {
    songs = new Map((await api.listSongs()).map((song) => [song.id, song]));
  } catch (error) {
    if (error instanceof api.ApiError && error.status === 401) api.setPassword("");
    showSignIn((error as Error).message);
    return;
  }
  $("sign-in").hidden = true;
  $("library").hidden = false;
  showSongs();
}

function showSignIn(error = ""): void {
  $("library").hidden = true;
  $("sign-in").hidden = false;
  $("sign-in-error").textContent = error;
  input("password").focus();
}

$("sign-in-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  api.setPassword(input("password").value);
  await openLibrary();
  if (!$("library").hidden) input("password").value = "";
});

$("sign-out").addEventListener("click", () => {
  uploader.stop();
  player.pause();
  player.hidden = true;
  api.setPassword("");
  songs.clear();
  rows.clear();
  $("songs").replaceChildren();
  showSignIn();
});

// ---------------------------------------------------------------- song list

function showSongs(): void {
  const all = [...songs.values()].sort((a, b) => b.addedAt - a.addedAt);
  const query = input("search").value.trim().toLowerCase();
  const found = all.filter((song) => `${song.title} ${song.artist} ${song.album}`.toLowerCase().includes(query));
  $("songs").replaceChildren(...found.map(rowFor));

  $("empty").hidden = found.length > 0;
  $("empty").textContent = all.length === 0 ? "No songs yet. Add some above and they'll show up here and in the app." : "No songs match your search.";
  const megabytes = Math.ceil(all.reduce((sum, song) => sum + song.size, 0) / 1e6);
  const size = megabytes < 1000 ? `${megabytes} MB` : `${(megabytes / 1000).toFixed(1)} GB`;
  $("summary").textContent = all.length ? `${plural(all.length, "song")}, ${size}` : "";
}

function rowFor(song: Song): HTMLLIElement {
  const existing = rows.get(song.id);
  if (existing) return existing;

  const cover = element("button", "cover");
  cover.ariaLabel = `Play ${song.title}`;
  cover.addEventListener("click", () => togglePlay(song.id));
  if (song.art) {
    const image = element("img");
    image.src = api.artUrl(song);
    image.alt = "";
    image.loading = "lazy";
    cover.append(image);
  }

  const text = element("div");
  text.append(
    element("p", "title", song.title),
    element("p", "byline", [song.artist || "Unknown artist", song.album].filter(Boolean).join(" · ")),
  );

  const edit = element("button", "quiet", "Edit");
  edit.ariaLabel = `Edit ${song.title}`;
  edit.addEventListener("click", () => openEditor(song.id));
  const remove = element("button", "quiet", "Delete");
  remove.ariaLabel = `Delete ${song.title}`;
  remove.addEventListener("click", () => deleteSong(song.id));
  const buttons = element("div");
  buttons.append(edit, remove);

  const row = element("li");
  row.append(cover, text, element("span", "length", song.duration ? clock(song.duration) : ""), buttons);
  row.classList.toggle("playing", song.id === playingId && !player.paused);
  rows.set(song.id, row);
  return row;
}

async function deleteSong(id: string): Promise<void> {
  const song = songs.get(id)!;
  if (!confirm(`Delete "${song.title}" from your cloud storage? The copy on your computer stays.`)) return;
  try {
    await api.deleteSong(id);
  } catch (error) {
    return showMessage(error);
  }
  if (playingId === id) {
    player.pause();
    player.hidden = true;
  }
  songs.delete(id);
  rows.delete(id);
  showMessage();
  showSongs();
}

function showMessage(error?: unknown): void {
  $("message").textContent = error ? (error as Error).message : "";
}

let searchTimer = 0;
input("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(showSongs, 120);
});

// ---------------------------------------------------------------- edit

let editing = "";
function openEditor(id: string): void {
  const song = songs.get(id)!;
  editing = id;
  input("edit-title").value = song.title;
  input("edit-artist").value = song.artist;
  input("edit-album").value = song.album;
  $("edit-error").textContent = "";
  $<HTMLDialogElement>("edit").showModal();
}
$("edit-cancel").addEventListener("click", () => $<HTMLDialogElement>("edit").close());
$("edit-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const song = await api.editSong(editing, {
      title: input("edit-title").value,
      artist: input("edit-artist").value,
      album: input("edit-album").value,
    });
    songs.set(song.id, song);
    rows.delete(song.id);
    showSongs();
    $<HTMLDialogElement>("edit").close();
  } catch (error) {
    $("edit-error").textContent = (error as Error).message;
  }
});

// ---------------------------------------------------------------- listen

function togglePlay(id: string): void {
  if (playingId === id && !player.paused) return player.pause();
  if (playingId !== id) {
    rows.get(playingId)?.classList.remove("playing");
    playingId = id;
    player.src = api.songUrl(songs.get(id)!);
    player.hidden = false;
  }
  player.play().catch(() => {});
}
for (const type of ["play", "pause"]) {
  player.addEventListener(type, () => rows.get(playingId)?.classList.toggle("playing", !player.paused));
}
player.addEventListener("error", () => showMessage(new Error("This song couldn't be played.")));

// ---------------------------------------------------------------- upload

const uploader = new Uploader(
  (id) => songs.has(id),
  (song) => {
    songs.set(song.id, song);
    // Adding many songs at once would redraw the list for each, so draw at most twice a second.
    redrawTimer ||= window.setTimeout(() => {
      redrawTimer = 0;
      showSongs();
    }, 500);
  },
  showUploads,
);
let redrawTimer = 0;
let uploading = false;

function showUploads(state: UploadState): void {
  uploading = state.busy;
  const handled = state.added + state.skipped;
  const failed = state.total - handled;
  $("uploads").hidden = state.total === 0 && state.problems.length === 0;
  $("uploads-status").textContent = state.busy
    ? `Adding songs: ${handled} of ${state.total} done. Keep this page open.`
    : [
        `${plural(state.added, "song")} added`,
        state.skipped ? `${state.skipped} already in your library` : "",
        failed ? `${failed} failed` : "",
      ]
        .filter(Boolean)
        .join(", ") + ".";
  $("uploads-progress").hidden = !state.busy;
  $<HTMLProgressElement>("uploads-progress").value = state.progress;
  $("uploads-retry").hidden = state.busy || !state.canRetry;
  $("uploads-close").hidden = state.busy;
  $("uploads-problems").replaceChildren(
    ...state.problems.map(({ name, reason }) => element("li", "error", `${name}: ${reason}`)),
  );
}

$("uploads-retry").addEventListener("click", () => uploader.retry());
$("uploads-close").addEventListener("click", () => uploader.clear());
for (const [button, picker] of [["pick-files", "files"], ["pick-folder", "folder"]]) {
  $(button).addEventListener("click", () => $(picker).click());
  $(picker).addEventListener("change", () => {
    uploader.add([...input(picker).files!]);
    input(picker).value = "";
  });
}

const draggingFiles = (event: DragEvent) =>
  !$("library").hidden && (event.dataTransfer?.types.includes("Files") ?? false);
addEventListener("dragover", (event) => {
  event.preventDefault();
  $("drop").hidden = !draggingFiles(event);
});
addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) $("drop").hidden = true;
});
addEventListener("drop", async (event) => {
  event.preventDefault();
  $("drop").hidden = true;
  if (draggingFiles(event)) uploader.add(await droppedFiles(event.dataTransfer!));
});
addEventListener("beforeunload", (event) => {
  if (uploading) event.preventDefault();
});

// ---------------------------------------------------------------- helpers

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

if (api.hasPassword()) void openLibrary();
else showSignIn();
