// Tiny JSON-file store. One file: data/history.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

export function createStore(path) {
  function read() {
    if (!existsSync(path)) return { suggestions: [] };
    return JSON.parse(readFileSync(path, 'utf8'));
  }

  function write(data) {
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
    renameSync(tmp, path); // atomic replace
  }

  return {
    all() {
      return read().suggestions;
    },
    getForDate(date) {
      return read().suggestions.find((s) => s.date === date) ?? null;
    },
    add(suggestion) {
      const data = read();
      if (data.suggestions.some((s) => s.date === suggestion.date)) {
        throw new Error(`a suggestion for ${suggestion.date} already exists`);
      }
      const record = {
        id: `${suggestion.date}-${data.suggestions.length + 1}`,
        status: 'pending',
        createdAt: new Date().toISOString(),
        ...suggestion,
      };
      data.suggestions.push(record);
      write(data);
      return record;
    },
    update(id, patch) {
      const data = read();
      const s = data.suggestions.find((x) => x.id === id);
      if (!s) throw new Error(`no suggestion ${id}`);
      Object.assign(s, patch);
      write(data);
      return s;
    },
  };
}
