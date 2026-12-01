// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import PkkPortal from './PkkPortal';

afterEach(cleanup);

describe('public TP PKK', () => {
  it('is reachable in both desktop and mobile navigation without an unprotected write path', () => {
    const portal = readFileSync(resolve(process.cwd(), 'src/components/PublicPortal.tsx'), 'utf8');
    expect(portal).toContain('<PkkPortal variant="desktop" />');
    expect(portal).toContain('<PkkPortal variant="mobile" onNavigate={() => setMobileMenuOpen(false)} />');
    const component = readFileSync(resolve(process.cwd(), 'src/components/PkkPortal.tsx'), 'utf8');
    expect(component).not.toMatch(/supabase|localStorage|fetch\(/);
  });

  it('uses the hamburger rather than a non-wrapping desktop nav at narrower lg widths', () => {
    const portal = readFileSync(resolve(process.cwd(), 'src/components/PublicPortal.tsx'), 'utf8');
    expect(portal).toContain('<nav className="hidden 2xl:flex items-center gap-1">');
    expect(portal).toContain('max-w-7xl 2xl:max-w-none mx-auto px-4');
    expect(portal).toContain('className="flex 2xl:hidden items-center gap-2"');
  });

  it('opens the bagan without publishing invented officer identities', () => {
    render(<PkkPortal variant="desktop" />);
    fireEvent.click(screen.getByRole('button', { name: 'TP PKK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tim Pengurus (Bagan)' }));
    const dialog = screen.getByRole('dialog', { name: 'Tim Pengurus TP PKK RW 10' });
    expect(within(dialog).getByText('Ketua TP PKK RW 10')).toBeTruthy();
    expect(within(dialog).getByText('Belum ada data pengurus.')).toBeTruthy();
    expect(dialog.textContent).not.toContain('Endang Sutrisno');
  });

  it('switches Pokja I–IV and shows empty member states', () => {
    render(<PkkPortal variant="desktop" />);
    fireEvent.click(screen.getByRole('button', { name: 'TP PKK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pokja I' }));
    const dialog = screen.getByRole('dialog', { name: 'Pokja I TP PKK RW 10' });
    expect(within(dialog).getByText('Belum ada data anggota.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pokja IV' }));
    expect(screen.getByRole('dialog', { name: 'Pokja IV TP PKK RW 10' })).toBeTruthy();
  });

  it('mounts the dialog directly under body, outside a filtered or scrollable header', () => {
    const { container } = render(<header style={{ filter: 'blur(0px)', overflow: 'auto' }}><PkkPortal variant="mobile" /></header>);
    fireEvent.click(screen.getByRole('button', { name: 'TP PKK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Galeri Kegiatan' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(container.contains(dialog)).toBe(false);
  });

  it('closes the parent mobile hamburger when a submenu choice is selected', () => {
    const portal = readFileSync(resolve(process.cwd(), 'src/components/PublicPortal.tsx'), 'utf8');
    expect(portal).toMatch(/<PkkPortal variant="mobile" onNavigate=\{\(\) => setMobileMenuOpen\(false\)\} \/>/);
    function MobileMenu() {
      const [visible, setVisible] = React.useState(true);
      return <nav aria-label="Menu seluler" hidden={!visible}><PkkPortal variant="mobile" onNavigate={() => setVisible(false)} /></nav>;
    }
    render(<MobileMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'TP PKK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pokja I' }));
    expect(screen.getByRole('navigation', { hidden: true }).hasAttribute('hidden')).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Pokja I TP PKK RW 10' })).toBeTruthy();
  });

  it('focuses the dialog, traps Tab at its edges, and restores focus on close', () => {
    render(<PkkPortal variant="desktop" />);
    const trigger = screen.getByRole('button', { name: 'TP PKK' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Pokja I' }));
    const dialog = screen.getByRole('dialog');
    const close = within(dialog).getByRole('button', { name: 'Tutup TP PKK' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    const last = within(dialog).getByRole('button', { name: 'Pokja IV' });
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.click(close);
    expect(document.activeElement).toBe(trigger);
  });

  it('returns focus to the visible hamburger after closing a mobile dialog', () => {
    function Mobile() {
      const [open, setOpen] = React.useState(true);
      return <><button aria-label="Buka Menu">Menu</button><nav hidden={!open}><PkkPortal variant="mobile" onNavigate={() => setOpen(false)} /></nav></>;
    }
    render(<Mobile />);
    fireEvent.click(screen.getByRole('button', { name: 'TP PKK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Galeri Kegiatan' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Buka Menu' }));
  });

  it('shows an empty gallery and closes it with Escape', () => {
    render(<PkkPortal variant="mobile" />);
    fireEvent.click(screen.getByRole('button', { name: 'TP PKK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Galeri Kegiatan' }));
    expect(screen.getByText('Belum ada foto kegiatan TP PKK.')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
