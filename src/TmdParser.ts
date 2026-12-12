export interface TmdExercise {
  name: string;
  note?: string;
  table: string[][];
}

export interface TmdFile {
  title?: string;
  preamble?: string;
  exercises: TmdExercise[];
}

function parseCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  for (let i = 1; i < line.length; i++) {
    const char = line[i];
    if (char === "\\" && (line[i + 1] === "|" || line[i + 1] === "\\")) {
      cell += line[++i];
    } else if (char === "|") {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || !cells.length) cells.push(cell.trim());
  return cells;
}

function parseExercise(name: string, lines: string[]): TmdExercise {
  const notes: string[] = [];
  const table: string[][] = [];
  let hasHeader = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("|")) {
      const cells = parseCells(line);
      // A completely blank row is an editable set, not a Markdown separator.
      if (table.length === 1 && cells.every(cell => /^:?-+:?$/.test(cell))) {
        hasHeader = true;
        continue;
      }
      if (!table.length) hasHeader = cells.some(cell => /^(вес|повторы?)$/i.test(cell));
      table.push(cells);
      continue;
    }
    // Older notes used one line per set: "50х8", "30 разминка" or just "25".
    const set = line.match(/^(\d+(?:[.,]\d+)?)(?:\s*[xх×]\s*(\d+))?(?:\s+(.+))?$/i);
    if (set && (set[2] || !set[3] || /^(разминка|на левую и правую)$/i.test(set[3]))) {
      table.push([set[1], set[2] ?? ""]);
      if (set[3]) notes.push(line);
    } else {
      notes.push(raw.replace(/^\s*> ?/, ""));
    }
  }

  if (!hasHeader) table.unshift(["Вес", "Повторы"]);
  const width = table.reduce((max, row) => Math.max(max, row.length), 0);
  for (const row of table) while (row.length < width) row.push("");
  return { name, note: notes.length ? notes.join("\n") : undefined, table };
}

export function parseTmd(content: string): TmdFile {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const title = lines[0]?.trim().match(/^\[\[(.*)\]\]$/)?.[1]?.trim();
  const exercises: TmdExercise[] = [];
  let preamble: string | undefined;
  let name = "";
  let body: string[] = [];

  function flush() {
    if (name) exercises.push(parseExercise(name, body));
    else if (body.some(line => line.trim())) preamble = body.join("\n").trim();
    body = [];
  }

  for (let i = title === undefined ? 0 : 1; i < lines.length; i++) {
    const heading = lines[i].match(/^###(?:\s+(.*))?$/);
    if (heading) {
      flush();
      name = heading[1]?.trim() ?? "";
    } else if (/^#\s+УТРОМ\s*$/i.test(lines[i]) && /^кардио$/i.test(lines[i + 1]?.trim())) {
      flush();
      name = "Кардио";
      body.push("УТРОМ");
      i++;
    } else {
      body.push(lines[i]);
    }
  }
  flush();
  return { title, preamble, exercises };
}

// Exercises live only in the companion JSON. Keep a general note in the
// header only if there are no rows to carry it (e.g. after deleting the last exercise).
export function serializeTmd(tmd: TmdFile): string {
  const title = tmd.title ? `[[${tmd.title}]]\n` : "";
  return !tmd.exercises.length && tmd.preamble ? title + tmd.preamble + "\n" : title;
}
