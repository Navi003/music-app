export const colors = {
  background: '#101117',
  surface: '#1b1c25',
  raised: '#272936',
  line: '#323544',
  text: '#f5f3f7',
  muted: '#a3a4b5',
  accent: '#ffb454',
  onAccent: '#14151d',
  error: '#ff8f8f',
};

/** Space at the sides of every screen. */
export const GUTTER = 18;

/** A dark color that is always the same for the same name, for covers and headers without a picture. */
export function tint(name: string, lightness = 30): string {
  let hash = 7;
  for (const letter of name.toLowerCase()) hash = (hash * 31 + letter.codePointAt(0)!) % 3600;
  return `hsl(${hash % 360}, 42%, ${lightness}%)`;
}
