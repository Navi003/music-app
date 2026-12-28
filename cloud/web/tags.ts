import { parseBlob, selectCover } from "music-metadata";

export interface SongInfo {
  title: string;
  artist: string;
  album: string;
  duration: number;
  cover: Blob | null;
}

const COVER_SIZE = 600;

/** Reads title, artist, cover and so on from inside the file, or guesses from the file name. */
export async function readInfo(file: File): Promise<SongInfo> {
  const guess = guessFromName(file.name);
  try {
    // `duration: true` reads the whole file when needed, for MP3s that don't state their length.
    const { common, format } = await parseBlob(file, { duration: true });
    const picture = selectCover(common.picture);
    return {
      title: common.title?.trim() || guess.title,
      artist: common.artist?.trim() || (common.title ? "" : guess.artist),
      album: common.album?.trim() || "",
      duration: format.duration ?? 0,
      cover: picture ? await shrinkCover(new Blob([picture.data as Uint8Array<ArrayBuffer>], { type: picture.format })) : null,
    };
  } catch {
    // Damaged tags don't mean damaged audio, so the song is still worth adding.
    return { ...guess, album: "", duration: 0, cover: null };
  }
}

/** "03 - Artist - Title.mp3" becomes the artist and title. */
export function guessFromName(name: string): { title: string; artist: string } {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replaceAll("_", " ")
    .replace(/^\s*(\d{1,2}\s*[.-]|0\d\s)\s*/, "")
    .trim();
  const [first, ...others] = base.split(" - ");
  if (others.length > 0) return { artist: first.trim(), title: others.join(" - ").trim() };
  return { artist: "", title: base || name };
}

async function shrinkCover(picture: Blob): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(picture);
    const scale = Math.min(1, COVER_SIZE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  } catch {
    return null;
  }
}
