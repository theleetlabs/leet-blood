// Reads the list of tables at the start of a .ttf file.

/** @returns {{ name: string, offset: number, length: number }[]} in the order they're stored */
export function readTables(buffer) {
  const view = new DataView(buffer);
  return Array.from({ length: view.getUint16(4) }, (_, i) => {
    const at = 12 + i * 16;
    const name = String.fromCharCode(...new Uint8Array(buffer, at, 4)).trim();
    return { name, offset: view.getUint32(at + 8), length: view.getUint32(at + 12) };
  }).sort((a, b) => a.offset - b.offset);
}

/** Draws the file to scale, with a name on each table wide enough to hold one. */
export function drawTables(list, tables) {
  const total = tables.reduce((sum, table) => sum + table.length, 0);
  list.replaceChildren(
    ...tables.map(({ name, length }) => {
      const item = document.createElement("li");
      item.style.flexGrow = length;
      item.title = `${name}, ${length.toLocaleString("en")} bytes`;
      item.classList.toggle("program", name === "Wasm");
      const label = document.createElement("span");
      label.textContent = name;
      label.classList.toggle("unseen", length / total < 0.06);
      item.append(label);
      return item;
    }),
  );
}
