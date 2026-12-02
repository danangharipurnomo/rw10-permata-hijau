import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { listPkkEntries, validatePkkEntry, type PkkEntry } from './pkk';

const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('./supabaseClient', () => ({ supabase: { from: db.from } }));

const sql = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261201_rw10_pkk.sql'), 'utf8');
const entry: PkkEntry = { id: 'x', section: 'galeri', role: '', name: '', caption: 'Rapat PKK', photo_path: '/pkk/rapat.webp', published: true, sort_order: 0 };
describe('isolated PKK authorization and content', () => {
  it('wraps the entire PKK migration in an explicit transaction', () => {
    expect(sql.trimStart()).toMatch(/^BEGIN\s*;/i);
    expect(sql.trimEnd()).toMatch(/COMMIT\s*;$/i);
  });
  it('loads every ordered page beyond the Supabase 1000-row response cap', async () => {
    const rows = Array.from({ length: 1001 }, (_, i) => ({ ...entry, id: String(i) }));
    const ranges: number[][] = [];
    const query = {
      select: vi.fn(), order: vi.fn(), eq: vi.fn(),
      range: vi.fn((start: number, end: number) => {
        ranges.push([start, end]);
        return Promise.resolve({ data: rows.slice(start, Math.min(end + 1, start + 1000)), error: null });
      }),
      then: (resolve: (value: unknown) => void) => resolve({ data: rows.slice(0, 1000), error: null }),
    };
    query.select.mockReturnValue(query); query.order.mockReturnValue(query); query.eq.mockReturnValue(query);
    db.from.mockReturnValue(query);
    expect((await listPkkEntries()).map((row) => row.id)).toEqual(rows.map((row) => row.id));
    expect(ranges).toEqual([[0, 999], [1000, 1999]]);
    expect(query.eq).toHaveBeenCalledWith('published', true);
  });
  it('keeps membership outside the exposed public schema and disallows client grants', () => {
    expect(sql).toMatch(/CREATE SCHEMA rw10_pkk_private/i);
    expect(sql).toMatch(/CREATE TABLE rw10_pkk_private\.pkk_members/i);
    expect(sql).toMatch(/REFERENCES auth\.users/i);
    expect(sql).toMatch(/REVOKE ALL ON (?:TABLE )?rw10_pkk_private\.pkk_members FROM PUBLIC, anon, authenticated/i);
    expect(sql).not.toMatch(/CREATE POLICY[^;]*ON rw10_pkk_private\.pkk_members/i);
  });
  it('allows published reads but RW-only writes via auth.uid membership', () => {
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/FOR SELECT TO anon USING \(published\)/i);
    expect(sql).toMatch(/FOR SELECT TO authenticated USING \(published OR \(SELECT public\.rw10_pkk_is_rw\(\)\)\)/i);
    expect(sql).toMatch(/FOR (?:ALL|INSERT|UPDATE|DELETE) TO authenticated/i);
    expect(sql).toMatch(/auth\.uid\(\)/i);
    expect(sql).toMatch(/WITH CHECK \(.*pkk_is_rw\(\)/i);
    expect(sql).not.toMatch(/FOR ALL USING \(true\)/i);
  });
  it('accepts only local image paths and rejects data URLs or remote hosts', () => {
    expect(validatePkkEntry(entry)).toEqual({ section: 'galeri', role: '', name: '', caption: 'Rapat PKK', photo_path: '/pkk/rapat.webp', published: true, sort_order: 0 });
    expect(() => validatePkkEntry({ ...entry, photo_path: 'data:image/png;base64,AAAA' })).toThrow();
    expect(() => validatePkkEntry({ ...entry, photo_path: 'https://evil.example/a.jpg' })).toThrow();
    expect(sql).toMatch(/photo_path ~ '\^\/pkk\//);
  });
  it('uses a single PostgreSQL regex escape for the literal image extension dot', () => {
    const pattern = sql.match(/photo_path ~ '([^']+)'/)?.[1];
    expect(pattern).toBe(String.raw`^/pkk/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$`);
  });
  it('keeps PKK RLS isolated: no later migration opens rw10_pkk_entries to anon writes', () => {
    const dir = resolve(process.cwd(), 'supabase/migrations');
    for (const file of readdirSync(dir).filter((name) => name > '20261201_rw10_pkk.sql')) {
      const text = readFileSync(resolve(dir, file), 'utf8');
      expect(text, file).not.toMatch(/rw10_pkk_entries[\s\S]*(?:USING \(true\)|TO anon[^;]*(?:INSERT|UPDATE|DELETE)|GRANT (?:INSERT|UPDATE|DELETE|ALL)[^;]*anon)/i);
    }
  });
  it('requires a real person name outside gallery and rejects invalid sections', () => {
    expect(() => validatePkkEntry({ ...entry, section: 'Pokja I' })).toThrow();
    expect(() => validatePkkEntry({ ...entry, section: 'arbitrary' as PkkEntry['section'] })).toThrow();
  });
});
