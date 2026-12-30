import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Shared DB State Check', () => {
  it('ensures data/shared_db.json exists with valid array collections', () => {
    const outPath = path.resolve(__dirname, '../data/shared_db.json');
    expect(fs.existsSync(outPath)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(outPath, 'utf-8'));
    expect(Array.isArray(parsed.applications)).toBe(true);
    expect(Array.isArray(parsed.evaluations)).toBe(true);
    expect(Array.isArray(parsed.approvals)).toBe(true);
  });
});
