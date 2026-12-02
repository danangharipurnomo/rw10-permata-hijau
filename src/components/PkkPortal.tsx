'use client';
/* eslint-disable @next/next/no-img-element -- approved local /public/pkk/ images have unknown dimensions */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { listPkkEntries, type PkkEntry } from '../lib/pkk';

const POKJA = ['Pokja I', 'Pokja II', 'Pokja III', 'Pokja IV'] as const;
type PkkView = 'bagan' | 'galeri' | (typeof POKJA)[number];

/** Public views render only published entries from the isolated PKK backend. */
export default function PkkPortal({ variant, onNavigate }: { variant: 'desktop' | 'mobile'; onNavigate?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState<PkkView | null>(null);
  const [entries, setEntries] = useState<PkkEntry[]>([]);
  const [loadError, setLoadError] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const isOpen = view !== null;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    listPkkEntries().then((data) => { if (active) { setEntries(data.filter((entry) => entry.published)); setLoadError(''); } })
      .catch(() => { if (active) { setEntries([]); setLoadError('Data TP PKK belum dapat dimuat.'); } });
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    dialog?.querySelector<HTMLButtonElement>('[aria-label="Tutup TP PKK"]')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setView(null);
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const fallback = variant === 'mobile' ? document.querySelector<HTMLButtonElement>('[aria-label="Buka Menu"]') : null;
      (fallback || trigger)?.focus();
    };
  }, [isOpen, variant]);

  const open = (next: PkkView) => {
    setExpanded(false);
    setEntries([]);
    setLoadError('');
    setView(next);
    onNavigate?.();
  };
  const items: { label: string; view: PkkView }[] = [
    { label: 'Tim Pengurus (Bagan)', view: 'bagan' },
    ...POKJA.map((label) => ({ label, view: label })),
    { label: 'Galeri Kegiatan', view: 'galeri' },
  ];
  const title = view === 'bagan' ? 'Tim Pengurus TP PKK RW 10' :
    view === 'galeri' ? 'Galeri Kegiatan TP PKK RW 10' : `${view} TP PKK RW 10`;
  const visible = entries.filter((entry) => entry.section === view);
  const officers = (role: string) => visible.filter((entry) => entry.role.trim().toLowerCase() === role.toLowerCase());
  const officerDetail = (entry: PkkEntry) => <><p>{entry.name}</p>{entry.caption && <p>{entry.caption}</p>}
    {entry.photo_path && <img src={entry.photo_path} alt={entry.name} className="mx-auto max-h-48 rounded-lg" />}</>;

  return (
    <>
      <div className={variant === 'desktop' ? 'relative' : 'border-t border-slate-100 pt-1'}>
        <button ref={triggerRef} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className={variant === 'desktop'
            ? 'px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-emerald-50'
            : 'w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-emerald-50'}>
          TP PKK <i aria-hidden="true" className="fa-solid fa-chevron-down text-xs ml-1" />
        </button>
        {expanded && (
          <div className={variant === 'desktop'
            ? 'absolute left-0 top-full z-50 w-60 rounded-2xl border border-slate-100 bg-white py-2 shadow-xl'
            : 'pl-4 pb-2 space-y-1'}>
            {items.map((item) => (
              <button key={item.view} type="button" onClick={() => open(item.view)}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-emerald-50 hover:text-emerald-700">
                {item.label}
              </button>
            ))}
            <Link href="/pkk/manage" className="block px-3 py-2 text-sm text-teal-700 hover:bg-emerald-50">Kelola TP PKK (RW)</Link>
          </div>
        )}
      </div>
      {view && createPortal(
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={(event) => { if (event.target === event.currentTarget) setView(null); }}>
          <section ref={dialogRef} role="dialog" aria-modal="true" aria-label={title}
            className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
            <header className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <h2 className="text-lg font-black text-slate-900">{title}</h2>
              <button type="button" onClick={() => setView(null)} aria-label="Tutup TP PKK"
                className="rounded-full px-3 py-1 text-xl text-slate-500 hover:bg-slate-100">×</button>
            </header>
            {loadError && <p role="alert" className="py-3 text-red-700">{loadError}</p>}
            {view === 'bagan' && (
              <div className="space-y-5 py-6 text-center">
                <div className="mx-auto max-w-xs rounded-2xl bg-teal-700 p-4 text-white">
                  <p className="text-xs font-bold uppercase">Ketua TP PKK RW 10</p>
                  {officers('Ketua').map((entry) => <div key={entry.id}>{officerDetail(entry)}</div>)}
                  {visible.length === 0 && <p>Belum ada data pengurus.</p>}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {['Wakil Ketua', 'Sekretaris', 'Bendahara'].map((role) => (
                    <div key={role} className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
                      <h3 className="font-bold text-teal-800">{role}</h3>{officers(role).length
                        ? officers(role).map((entry) => <div key={entry.id}>{officerDetail(entry)}</div>)
                        : <p className="text-sm text-slate-500">Belum tersedia</p>}
                    </div>
                  ))}
                </div>
                {visible.filter((entry) => !['ketua', 'wakil ketua', 'sekretaris', 'bendahara'].includes(entry.role.trim().toLowerCase())).map((entry) => <article key={entry.id} className="rounded-xl border p-3">
                  <strong>{entry.role}</strong>{officerDetail(entry)}
                </article>)}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {POKJA.map((name) => (
                    <button key={name} type="button" onClick={() => setView(name)}
                      className="rounded-2xl border border-teal-200 p-4 text-sm font-bold text-teal-800 hover:bg-teal-50">
                      {name}<span className="block text-xs font-normal text-slate-500">Lihat anggota →</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {view !== 'bagan' && view !== 'galeri' && (
              <div className="space-y-5 py-6">
                <div className="flex flex-wrap gap-2">{POKJA.map((name) => (
                  <button key={name} type="button" onClick={() => setView(name)}
                    aria-pressed={view === name}
                    className={`rounded-xl px-4 py-2 text-xs font-bold ${view === name ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {name}
                  </button>
                ))}</div>
                <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
                  <h3 className="font-bold text-teal-800">Koordinator {view}</h3>
                  {officers('Koordinator').length
                    ? officers('Koordinator').map((entry) => <div key={entry.id}>{officerDetail(entry)}</div>)
                    : <p className="text-sm text-slate-500">Belum tersedia</p>}
                </div>
                <h3 className="text-sm font-bold text-slate-700">Daftar Anggota</h3>
                {visible.length === 0 && <p className="text-sm text-slate-500">Belum ada data anggota.</p>}
                {visible.filter((entry) => entry.role.trim().toLowerCase() !== 'koordinator').map((entry) => <article key={entry.id} className="rounded-xl border p-3">
                  <strong>{entry.role}</strong>{officerDetail(entry)}
                </article>)}
              </div>
            )}
            {view === 'galeri' && (entries.filter((entry) => entry.section === 'galeri').length === 0
              ? <p className="py-10 text-center text-sm text-slate-500">Belum ada foto kegiatan TP PKK.</p>
              : <div className="grid gap-4 py-5 sm:grid-cols-2">{entries.filter((entry) => entry.section === 'galeri').map((entry) => <figure key={entry.id} className="rounded-xl border p-3">
                <img src={entry.photo_path} alt={entry.caption} className="w-full rounded-lg object-cover" /><figcaption className="mt-2">{entry.caption}</figcaption>
              </figure>)}</div>)}
          </section>
        </div>, document.body
      )}
    </>
  );
}
