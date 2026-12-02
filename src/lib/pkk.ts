import { supabase } from './supabaseClient';

export const PKK_SECTIONS = ['bagan', 'Pokja I', 'Pokja II', 'Pokja III', 'Pokja IV', 'galeri'] as const;
export type PkkSection = (typeof PKK_SECTIONS)[number];
export interface PkkEntry {
  id: string;
  section: PkkSection;
  role: string;
  name: string;
  caption: string;
  photo_path: string;
  published: boolean;
  sort_order: number;
}

export function validatePkkEntry(entry: PkkEntry): Omit<PkkEntry, 'id'> {
  const { section, role, name, caption, photo_path, published, sort_order } = entry;
  if (!PKK_SECTIONS.includes(section) || typeof published !== 'boolean' || !Number.isInteger(sort_order) || sort_order < 0 || sort_order > 9999 ||
      role.length > 80 || name.length > 120 || caption.length > 500 ||
      (section !== 'galeri' && !name.trim()) || (section === 'galeri' && !caption.trim()) ||
      (photo_path !== '' && !/^\/pkk\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/.test(photo_path)) ||
      (section === 'galeri' && !photo_path)) {
    throw new Error('Data TP PKK tidak valid. Foto harus berupa path lokal /pkk/nama.webp yang sudah diterbitkan.');
  }
  return { section, role: role.trim(), name: name.trim(), caption: caption.trim(), photo_path, published, sort_order };
}

export async function listPkkEntries(manage = false): Promise<PkkEntry[]> {
  if (!supabase) throw new Error('Konfigurasi Supabase belum tersedia.');
  const pageSize = 1000;
  const entries: PkkEntry[] = [];
  for (let start = 0; ; start += pageSize) {
    let query = supabase.from('rw10_pkk_entries').select('id,section,role,name,caption,photo_path,published,sort_order').order('sort_order').order('id');
    if (!manage) query = query.eq('published', true);
    const { data, error } = await query.range(start, start + pageSize - 1);
    if (error) throw error;
    const page = (data || []) as PkkEntry[];
    entries.push(...page);
    if (page.length < pageSize) break;
  }
  return entries;
}

export async function savePkkEntry(entry: PkkEntry) {
  if (!supabase) throw new Error('Konfigurasi Supabase belum tersedia.');
  const payload = validatePkkEntry(entry);
  const result = entry.id ? await supabase.from('rw10_pkk_entries').update(payload).eq('id', entry.id).select('id').single()
    : await supabase.from('rw10_pkk_entries').insert(payload).select('id').single();
  if (result.error) throw result.error;
  return result.data;
}

export async function deletePkkEntry(id: string) {
  if (!supabase) throw new Error('Konfigurasi Supabase belum tersedia.');
  const { data, error } = await supabase.from('rw10_pkk_entries').delete().eq('id', id).select('id').single();
  if (error) throw error;
  return data;
}
