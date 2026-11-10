/** The project limit is words, counted as nonempty runs separated by whitespace. */
export const SOCIAL_WORD_LIMIT = 500;
export function countWords(value: string) { return value.trim() ? value.trim().split(/\s+/u).length : 0; }
