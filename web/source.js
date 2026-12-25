// Cuts pieces out of the real source files, so the page can't drift from the code, and colors them.

const WORDS =
  /(\/\/.*$)|\b(pub|priv|fn|let|mut|if|else|return|defer|provide|needs|for|in|const|struct|match|Package)\b/g;

export const lines = (source) => source.split("\n");

/** From `start` up to and including the next `end`. */
export function cut(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`The source has no "${start}".`);
  return source.slice(from, to + end.length).trimEnd();
}

/** Fills a code element and returns one span for each line. */
export function showCode(element, source) {
  const spans = lines(source).map((line) => {
    const span = document.createElement("span");
    span.className = "line";
    let done = 0;
    for (const match of line.matchAll(WORDS)) {
      const part = document.createElement("span");
      part.className = match[1] ? "comment" : "keyword";
      part.textContent = match[0];
      span.append(line.slice(done, match.index), part);
      done = match.index + match[0].length;
    }
    span.append(`${line.slice(done)}\n`);
    return span;
  });
  element.replaceChildren(...spans);
  return spans;
}
