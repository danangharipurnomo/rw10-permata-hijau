'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';
import { deletePkkEntry, listPkkEntries, PKK_SECTIONS, savePkkEntry, type PkkEntry } from '../lib/pkk';

const blank = (): PkkEntry => ({ id: '', section: 'bagan', role: '', name: '', caption: '', photo_path: '', published: false, sort_order: 0 });

export default function PkkManage() {
  const [access, setAccess] = useState<'loading' | 'guest' | 'denied' | 'rw'>('loading');
  const [entries, setEntries] = useState<PkkEntry[]>([]);
  const [form, setForm] = useState<PkkEntry>(blank);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registering, setRegistering] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const checkId = useRef(0);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const id = ++checkId.current;
      if (!supabase) { if (active) { setAccess('guest'); setMessage('Konfigurasi Supabase belum tersedia.'); } return; }
      let stage: 'auth' | 'membership' | 'entries' = 'auth';
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!active || id !== checkId.current) return;
        if (error || !user) { setAccess('guest'); setEntries([]); return; }
        stage = 'membership';
        const result = await supabase.rpc('rw10_pkk_is_rw');
        if (!active || id !== checkId.current) return;
        if (result.error) { setAccess('denied'); setEntries([]); setMessage('Verifikasi RW gagal: ' + result.error.message); return; }
        if (!result.data) { setAccess('denied'); setEntries([]); return; }
        setAccess('rw');
        stage = 'entries';
        const data = await listPkkEntries(true);
        if (active && id === checkId.current) setEntries(data);
      } catch (err) {
        if (!active || id !== checkId.current) return;
        setEntries([]);
        setAccess(stage === 'auth' ? 'guest' : stage === 'membership' ? 'denied' : 'rw');
        setMessage(`${stage === 'auth' ? 'Gagal memeriksa akun' : stage === 'membership' ? 'Verifikasi RW gagal' : 'Gagal memuat data'}: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    // Supabase Auth callbacks run under its lock; defer other Auth/API calls.
    const subscription = supabase?.auth.onAuthStateChange(() => {
      ++checkId.current;
      setAccess('loading'); setEntries([]); setForm(blank()); setMessage(''); setBusy(false);
      setTimeout(() => { if (active) void check(); }, 0);
    });
    void check();
    return () => { active = false; subscription?.data.subscription.unsubscribe(); };
  }, []);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setMessage('');
    try {
      if (registering) {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: `${window.location.origin}/pkk/manage` },
        });
        if (error) setMessage('Gagal mendaftar: ' + error.message);
        else if (data.session) setMessage('Akun dibuat, tetapi konfirmasi email tampaknya tidak aktif. Hubungi pemilik proyek untuk verifikasi dan pemberian akses RW; pendaftaran tidak memberi hak kelola.');
        else setMessage('Permintaan pendaftaran diterima. Periksa email dan klik tautan konfirmasi, lalu kembali ke /pkk/manage untuk masuk. Hubungi pemilik proyek agar akun terverifikasi diberi akses RW; pendaftaran tidak memberi hak kelola.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setMessage('Gagal masuk: ' + error.message);
      }
    } catch (err) { setMessage(`Gagal ${registering ? 'mendaftar' : 'masuk'}: ${err instanceof Error ? err.message : String(err)}`); }
    finally { setPassword(''); setBusy(false); }
  };
  const logout = async () => {
    ++checkId.current;
    setAccess('guest'); setEntries([]); setForm(blank()); setMessage(''); setBusy(false);
    try {
      const { error } = await supabase!.auth.signOut();
      if (error) setMessage('Gagal keluar: ' + error.message);
    } catch (err) { setMessage('Gagal keluar: ' + (err instanceof Error ? err.message : String(err))); }
  };
  const refresh = async () => {
    const id = checkId.current;
    const data = await listPkkEntries(true);
    if (id === checkId.current) setEntries(data);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    const id = checkId.current;
    try {
      await savePkkEntry(form);
      if (id !== checkId.current) return;
      await refresh();
      if (id !== checkId.current) return;
      setForm(blank()); setMessage('Data tersimpan.');
    } catch (err) { if (id === checkId.current) setMessage('Gagal menyimpan: ' + String(err)); }
    finally { if (id === checkId.current) setBusy(false); }
  };
  const remove = async (entry: PkkEntry) => {
    if (!window.confirm(`Hapus ${entry.name || entry.caption}?`)) return;
    setBusy(true); setMessage('');
    const id = checkId.current;
    try {
      await deletePkkEntry(entry.id);
      if (id !== checkId.current) return;
      await refresh();
      if (id !== checkId.current) return;
      setForm(blank()); setMessage('Data dihapus.');
    } catch (err) { if (id === checkId.current) setMessage('Gagal menghapus: ' + String(err)); }
    finally { if (id === checkId.current) setBusy(false); }
  };
  const field = <K extends keyof PkkEntry>(key: K, value: PkkEntry[K]) => setForm((current) => ({ ...current, [key]: value }));

  return <main className="mx-auto max-w-4xl p-5 sm:p-10 space-y-6">
    <Link href="/" className="text-teal-700 underline">← Portal RW 10</Link>
    <h1 className="text-2xl font-bold">Kelola TP PKK RW 10</h1>
    <p className="text-sm text-slate-600">Akun Supabase Auth RW khusus TP PKK; login dashboard lama tidak memberi akses di sini.</p>
    {message && <p role="alert" className="rounded-lg bg-amber-50 p-3">{message}</p>}
    {access === 'loading' && <p>Memeriksa akses…</p>}
    {access === 'guest' && <div className="max-w-sm space-y-3">
      <form onSubmit={login} className="space-y-3">
        {registering && <p className="text-sm text-slate-700">Gunakan email milik Anda dan buat kata sandi unik. Pendaftaran tidak memberikan hak kelola; hanya pemilik proyek dapat memberi keanggotaan RW setelah akun diverifikasi.</p>}
        <label className="block">Email<input aria-label="Email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="block w-full rounded border p-2" /></label>
        <label className="block">Kata sandi<input aria-label="Kata sandi" type="password" required autoComplete={registering ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="block w-full rounded border p-2" /></label>
        <button disabled={busy || !supabase} className="rounded bg-teal-700 px-4 py-2 text-white">{registering ? 'Daftar dan kirim konfirmasi' : 'Masuk'}</button>
      </form>
      <button type="button" disabled={busy} onClick={() => { setRegistering(!registering); setPassword(''); setMessage(''); }} className="text-teal-700 underline">{registering ? 'Sudah punya akun? Masuk' : 'Buat akun'}</button>
    </div>}
    {access === 'denied' && <><p>Anda tidak memiliki akses RW untuk TP PKK.</p><p>Setelah konfirmasi email, hubungi pemilik proyek untuk memverifikasi akun dan memberikan keanggotaan RW. Pendaftaran saja tidak memberi akses.</p><button onClick={logout} className="underline">Keluar</button></>}
    {access === 'rw' && <>
      <button onClick={logout} className="text-teal-700 underline">Keluar dari akun PKK</button>
      <form onSubmit={save} className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="font-semibold">{form.id ? 'Ubah entri' : 'Tambah entri'}</h2>
        <label className="block">Bagian<select className="block w-full rounded border p-2" value={form.section} onChange={(e) => field('section', e.target.value as PkkEntry['section'])}>{PKK_SECTIONS.map((section) => <option key={section} value={section}>{section}</option>)}</select></label>
        {form.section !== 'galeri' && <><label className="block">Jabatan<input className="block w-full rounded border p-2" maxLength={80} value={form.role} onChange={(e) => field('role', e.target.value)} /></label>
        <label className="block">Nama pengurus<input className="block w-full rounded border p-2" required maxLength={120} value={form.name} onChange={(e) => field('name', e.target.value)} /></label></>}
        <label className="block">Keterangan / judul foto<input className="block w-full rounded border p-2" required={form.section === 'galeri'} maxLength={500} value={form.caption} onChange={(e) => field('caption', e.target.value)} /></label>
        <label className="block">Path foto lokal (opsional kecuali galeri)<input className="block w-full rounded border p-2" required={form.section === 'galeri'} placeholder="/pkk/foto-kegiatan.webp" value={form.photo_path} onChange={(e) => field('photo_path', e.target.value)} /></label>
        <p className="text-xs text-slate-600">Foto harus lebih dulu ditempatkan di public/pkk/ dan dideploy; tidak ada unggah atau URL eksternal.</p>
        <label className="block">Urutan<input type="number" min="0" max="9999" className="block w-full rounded border p-2" value={form.sort_order} onChange={(e) => field('sort_order', Number(e.target.value))} /></label>
        <label className="flex gap-2"><input type="checkbox" checked={form.published} onChange={(e) => field('published', e.target.checked)} /> Terbitkan untuk publik</label>
        <button disabled={busy} className="rounded bg-teal-700 px-4 py-2 text-white">Simpan</button>{form.id && <button type="button" className="ml-3 underline" onClick={() => setForm(blank())}>Batal</button>}
      </form>
      <section className="space-y-3"><h2 className="font-semibold">Daftar entri</h2>{entries.length === 0 && <p>Belum ada entri.</p>}
        {entries.map((entry) => <div key={entry.id} className="rounded-xl border bg-white p-4">
          <strong>{entry.section}: {entry.name || entry.caption}</strong> <span>{entry.published ? 'Terbit' : 'Draf'}</span>
          <div className="flex gap-4"><button className="text-teal-700 underline" onClick={() => setForm(entry)}>Ubah</button><button disabled={busy} className="text-red-700 underline" onClick={() => remove(entry)}>Hapus</button></div>
        </div>)}
      </section>
    </>}
  </main>;
}
