import { ApiError, putArt, putSong, type Song } from "./api.ts";
import { readInfo } from "./tags.ts";

const PLAYABLE = /\.(mp3|m4a|aac|flac|wav)$/i;
const OTHER_AUDIO = /\.(ogg|opus|oga|wma|aif|aiff|alac|ape|webm|m4p|m4b)$/i;
const MAX_BYTES = 100_000_000;
const AT_ONCE = 3;

export interface UploadState {
  busy: boolean;
  total: number;
  added: number;
  /** Songs that were already in the library. */
  skipped: number;
  /** From 0 to 1, by size. */
  progress: number;
  problems: { name: string; reason: string }[];
  canRetry: boolean;
}

interface Item {
  file: File;
  sent: number;
  state: "waiting" | "working" | "added" | "skipped" | "failed" | "refused";
  reason: string;
}

/** Uploads songs a few at a time, skipping any the library already has. */
export class Uploader {
  private items: Item[] = [];
  private workers = 0;
  private sentArt = new Map<string, Promise<unknown>>();

  constructor(
    private readonly has: (id: string) => boolean,
    private readonly onAdded: (song: Song) => void,
    private readonly onChange: (state: UploadState) => void,
  ) {}

  add(files: File[]): void {
    if (this.workers === 0 && !this.items.some((item) => item.state === "failed")) this.items = [];
    for (const file of files) {
      // Folders are full of covers, playlists and .DS_Store files. Only mention audio we can't take.
      if (PLAYABLE.test(file.name) && !file.name.startsWith("._")) {
        const reason = file.size > MAX_BYTES ? "Larger than 100 MB" : file.size === 0 ? "The file is empty" : "";
        this.items.push({ file, sent: 0, state: reason ? "refused" : "waiting", reason });
      } else if (OTHER_AUDIO.test(file.name)) {
        const reason = /\.m4p$/i.test(file.name)
          ? "Copy-protected by Apple, so other apps can't play it"
          : "This format doesn't play on both iPhone and Android. Convert it to MP3 or M4A first";
        this.items.push({ file, sent: 0, state: "refused", reason });
      }
    }
    this.start();
  }

  retry(): void {
    for (const item of this.items) if (item.state === "failed") item.state = "waiting";
    this.start();
  }

  clear(): void {
    this.items = [];
    this.changed();
  }

  /** Stops whatever hasn't started, for signing out. */
  stop(): void {
    this.items = this.items.filter((item) => item.state === "working");
  }

  private start(): void {
    // A worker with nothing to do stops by itself.
    for (let free = AT_ONCE - this.workers; free > 0; free--) {
      this.workers++;
      void this.work();
    }
    this.changed();
  }

  private async work(): Promise<void> {
    let item: Item | undefined;
    while ((item = this.items.find((candidate) => candidate.state === "waiting"))) {
      item.state = "working";
      item.sent = 0;
      this.changed();
      try {
        item.state = (await this.upload(item)) ? "added" : "skipped";
      } catch (error) {
        item.state = "failed";
        item.reason = error instanceof ApiError ? error.message : "Couldn't read this file";
      }
      this.changed();
    }
    this.workers--;
    this.changed();
  }

  private async upload(item: Item): Promise<boolean> {
    const { file } = item;
    const extension = PLAYABLE.exec(file.name)![1].toLowerCase();
    const id = `${await sha256(file)}.${extension}`;
    if (this.has(id)) return false;

    const { cover, ...info } = await readInfo(file);
    const art = cover ? await this.uploadArt(cover) : "";
    const song = await putSong(id, file, { ...info, art }, (bytes) => {
      item.sent = Math.min(bytes, file.size);
      this.changed();
    });
    this.onAdded(song);
    return true;
  }

  /** A song without its cover is better than no song, so a failed cover is not an error. */
  private async uploadArt(cover: Blob): Promise<string> {
    const id = await sha256(cover);
    let sending = this.sentArt.get(id);
    if (!sending) {
      sending = putArt(id, cover);
      this.sentArt.set(id, sending);
    }
    try {
      await sending;
      return id;
    } catch {
      this.sentArt.delete(id);
      return "";
    }
  }

  private changed(): void {
    const items = this.items;
    const accepted = items.filter((item) => item.state !== "refused");
    const bytes = accepted.reduce((sum, item) => sum + item.file.size, 0);
    const done = accepted.reduce(
      (sum, item) => sum + (item.state === "waiting" || item.state === "working" ? item.sent : item.file.size),
      0,
    );
    this.onChange({
      busy: this.workers > 0,
      total: accepted.length,
      added: items.filter((item) => item.state === "added").length,
      skipped: items.filter((item) => item.state === "skipped").length,
      progress: bytes ? done / bytes : 0,
      problems: items
        .filter((item) => item.state === "failed" || item.state === "refused")
        .map((item) => ({ name: item.file.name, reason: item.reason })),
      canRetry: items.some((item) => item.state === "failed"),
    });
  }
}

async function sha256(data: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await data.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Everything that was dropped, including files inside folders. */
export async function droppedFiles(data: DataTransfer): Promise<File[]> {
  // The browser empties `data` after the first await, so collect the entries up front.
  const entries = [...data.items].map((item) => item.webkitGetAsEntry()).filter((entry) => entry !== null);
  return (await Promise.all(entries.map(filesIn))).flat();
}

async function filesIn(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((resolve) => (entry as FileSystemFileEntry).file((file) => resolve([file]), () => resolve([])));
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const files: File[] = [];
  // A reader returns at most 100 entries per call.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
    if (batch.length === 0) return files;
    for (const child of batch) files.push(...(await filesIn(child)));
  }
}
