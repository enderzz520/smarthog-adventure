export interface Sentence {
  text: string;
  /** Where each word starts inside `text` */
  wordStarts: number[];
}

/** The splitter ends a sentence after these when a name follows: "Mr. | McGregor" */
const TITLE_END = /(^|[\s“"(])(Mr|Mrs|Ms|Dr|St|Prof)\.\s*$/;

/** A line of verse that runs on into the next one */
const LINE_END = /[^.!?…”’"\s]\s*\n\s*$/;

/** Joined together again, the sentences give back the paragraph exactly. */
export function splitSentences(paragraph: string): Sentence[] {
  const parts: string[] = [];
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(paragraph)) {
    const last = parts.length - 1;
    const goesOn =
      last >= 0 &&
      (TITLE_END.test(parts[last]) ||
        LINE_END.test(parts[last]) ||
        !/[\p{L}\p{N}]/u.test(parts[last]) ||
        !/[\p{L}\p{N}]/u.test(segment) || // a closing quote on its own
        /^\p{Ll}/u.test(segment)); // “Stop!” | cried Peter
    if (goesOn) parts[last] += segment;
    else parts.push(segment);
  }
  return parts.map((text) => ({
    text,
    // A dash without spaces still separates two words
    wordStarts: [...text.matchAll(/[^\s—]+—*|—+/g)].map((m) => m.index),
  }));
}

/** The word being read at this position of the sentence; -1 before the first one. */
export function wordAt(sentence: Sentence, charIndex: number): number {
  return sentence.wordStarts.filter((start) => start <= charIndex).length - 1;
}
