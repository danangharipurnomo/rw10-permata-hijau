// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PkkManage from './PkkManage';
import { deletePkkEntry, listPkkEntries, savePkkEntry } from '../lib/pkk';

const auth = vi.hoisted(() => ({
  getUser: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), rpc: vi.fn(), onAuthStateChange: vi.fn(),
}));
vi.mock('../lib/supabaseClient', () => ({ supabase: {
  auth: { getUser: auth.getUser, signInWithPassword: auth.signInWithPassword, signUp: auth.signUp, signOut: auth.signOut, onAuthStateChange: auth.onAuthStateChange },
  rpc: auth.rpc,
} }));
vi.mock('../lib/pkk', async (importOriginal) => ({ ...await importOriginal<typeof import('../lib/pkk')>(), listPkkEntries: vi.fn().mockResolvedValue([]), savePkkEntry: vi.fn(), deletePkkEntry: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('PKK manager authorization', () => {
  it('recovers to guest login when getUser rejects', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockRejectedValue(new Error('network offline'));
    render(<PkkManage />);
    expect(await screen.findByRole('button', { name: 'Masuk' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('network offline');
    expect(screen.queryByText('Memeriksa akses…')).toBeNull();
  });
  it('denies access and clears entries when the membership RPC rejects', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'rw' } }, error: null });
    auth.rpc.mockRejectedValue(new Error('RPC offline'));
    render(<PkkManage />);
    expect(await screen.findByText(/tidak memiliki akses RW/i)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('RPC offline');
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
  });
  it.each([
    ['Masuk', 'signInWithPassword', 'Gagal masuk'],
    ['Daftar dan kirim konfirmasi', 'signUp', 'Gagal mendaftar'],
  ] as const)('reports a rejected %s request and reenables the form', async (button, method, prefix) => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    auth[method].mockRejectedValue(new Error('network offline'));
    render(<PkkManage />);
    await screen.findByRole('button', { name: 'Masuk' });
    if (method === 'signUp') fireEvent.click(screen.getByRole('button', { name: 'Buat akun' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rw@example.org' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: button }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(`${prefix}: network offline`));
    expect((screen.getByRole('button', { name: button }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText('Kata sandi') as HTMLInputElement).value).toBe('');
  });
  it('reports a rejected signOut without leaving the manager stuck or exposing the editor', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'rw' } }, error: null });
    auth.rpc.mockResolvedValue({ data: true, error: null });
    auth.signOut.mockRejectedValue(new Error('network offline'));
    vi.mocked(listPkkEntries).mockResolvedValue([]);
    render(<PkkManage />);
    fireEvent.click(await screen.findByRole('button', { name: /keluar dari akun PKK/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Gagal keluar: network offline'));
    expect(screen.getByRole('button', { name: 'Masuk' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
  });
  it('does not reset a new session form or show success when an old save completes', async () => {
    let transition: () => void = () => {};
    auth.onAuthStateChange.mockImplementation((callback: () => void) => {
      transition = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'rw' } }, error: null });
    auth.rpc.mockResolvedValue({ data: true, error: null });
    auth.signOut.mockResolvedValue({ error: null });
    let finishSave!: (value: { id: string }) => void;
    vi.mocked(savePkkEntry).mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }));
    vi.mocked(listPkkEntries).mockResolvedValue([]);
    render(<PkkManage />);
    await screen.findByRole('button', { name: /simpan/i });
    fireEvent.change(screen.getByLabelText('Nama pengurus'), { target: { value: 'Old edit' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan/i }));
    await waitFor(() => expect(savePkkEntry).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: /keluar dari akun PKK/i }));
    act(() => transition());
    await screen.findByRole('button', { name: /simpan/i });
    fireEvent.change(screen.getByLabelText('Nama pengurus'), { target: { value: 'New edit' } });
    await act(async () => { finishSave({ id: 'old' }); });
    expect((screen.getByLabelText('Nama pengurus') as HTMLInputElement).value).toBe('New edit');
    expect(screen.queryByText('Data tersimpan.')).toBeNull();
  });
  it('does not reset a new session form or show success when an old delete completes', async () => {
    let transition: () => void = () => {};
    auth.onAuthStateChange.mockImplementation((callback: () => void) => {
      transition = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'rw' } }, error: null });
    auth.rpc.mockResolvedValue({ data: true, error: null });
    auth.signOut.mockResolvedValue({ error: null });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    let finishDelete!: (value: { id: string }) => void;
    vi.mocked(deletePkkEntry).mockImplementationOnce(() => new Promise((resolve) => { finishDelete = resolve; }));
    vi.mocked(listPkkEntries).mockResolvedValueOnce([{ id: 'old', section: 'bagan', role: '', name: 'Old officer', caption: '', photo_path: '', published: false, sort_order: 0 }]).mockResolvedValue([]);
    render(<PkkManage />);
    await screen.findByText(/Old officer/);
    fireEvent.click(screen.getByRole('button', { name: /hapus/i }));
    await waitFor(() => expect(deletePkkEntry).toHaveBeenCalledWith('old'));
    fireEvent.click(screen.getByRole('button', { name: /keluar dari akun PKK/i }));
    act(() => transition());
    await screen.findByRole('button', { name: /simpan/i });
    fireEvent.change(screen.getByLabelText('Nama pengurus'), { target: { value: 'New edit' } });
    await act(async () => { finishDelete({ id: 'old' }); });
    expect((screen.getByLabelText('Nama pengurus') as HTMLInputElement).value).toBe('New edit');
    expect(screen.queryByText('Data dihapus.')).toBeNull();
    vi.mocked(window.confirm).mockRestore();
  });
  it('discards an in-flight RW list when auth transitions to a guest', async () => {
    let transition: () => void = () => {};
    auth.onAuthStateChange.mockImplementation((callback: () => void) => {
      transition = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    auth.getUser.mockResolvedValueOnce({ data: { user: { id: 'rw' } }, error: null })
      .mockResolvedValue({ data: { user: null }, error: null });
    auth.rpc.mockResolvedValue({ data: true, error: null });
    let resolveList!: (entries: typeof sample) => void;
    const sample = [{ id: '1', section: 'bagan' as const, role: 'Ketua', name: 'Private officer', caption: '', photo_path: '', published: false, sort_order: 0 }];
    vi.mocked(listPkkEntries).mockImplementationOnce(() => new Promise((resolve) => { resolveList = resolve; }));
    render(<PkkManage />);
    await waitFor(() => expect(listPkkEntries).toHaveBeenCalledWith(true));
    act(() => transition());
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: /masuk/i })).toBeTruthy());
    auth.getUser.mockResolvedValue({ data: { user: { id: 'rw-again' } }, error: null });
    transition();
    await waitFor(() => expect(listPkkEntries).toHaveBeenCalledTimes(2));
    await act(async () => { resolveList(sample); });
    expect(screen.getByRole('button', { name: /simpan/i })).toBeTruthy();
    expect(screen.queryByText(/Private officer/)).toBeNull();
  });
  it('does not restore a pre-signout refresh after a new RW session begins', async () => {
    let transition: () => void = () => {};
    auth.onAuthStateChange.mockImplementation((callback: () => void) => {
      transition = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'rw' } }, error: null });
    auth.rpc.mockResolvedValue({ data: true, error: null });
    auth.signOut.mockResolvedValue({ error: null });
    vi.mocked(savePkkEntry).mockResolvedValue({ id: 'saved' });
    let resolveRefresh!: (entries: Awaited<ReturnType<typeof listPkkEntries>>) => void;
    vi.mocked(listPkkEntries).mockResolvedValueOnce([])
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRefresh = resolve; }))
      .mockResolvedValueOnce([]);
    render(<PkkManage />);
    await waitFor(() => expect(screen.getByRole('button', { name: /simpan/i })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Nama pengurus'), { target: { value: 'Name' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan/i }));
    await waitFor(() => expect(listPkkEntries).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: /keluar dari akun PKK/i }));
    act(() => transition());
    await waitFor(() => expect(listPkkEntries).toHaveBeenCalledTimes(3));
    await act(async () => { resolveRefresh([{ id: 'old', section: 'bagan', role: '', name: 'Old session', caption: '', photo_path: '', published: false, sort_order: 0 }]); });
    expect(screen.queryByText(/Old session/)).toBeNull();
  });
  it('refuses the management form for a signed-in user without RW membership', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'someone' } }, error: null });
    auth.rpc.mockResolvedValue({ data: false, error: null });
    render(<PkkManage />);
    await waitFor(() => expect(screen.getByText(/tidak memiliki akses RW/i)).toBeTruthy());
    expect(screen.getByText(/pemilik proyek.*keanggotaan RW/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
  });
  it('registers an operator with a confirmation redirect but never unlocks management on signup', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    auth.signUp.mockResolvedValue({ data: { user: { id: 'new-user' }, session: null }, error: null });
    render(<PkkManage />);
    fireEvent.click(await screen.findByRole('button', { name: /buat akun/i }));
    expect(screen.getByText(/pendaftaran tidak memberikan hak kelola/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'operator@example.org' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'unique-password' } });
    fireEvent.click(screen.getByRole('button', { name: /daftar dan kirim konfirmasi/i }));
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith({
      email: 'operator@example.org', password: 'unique-password',
      options: { emailRedirectTo: `${window.location.origin}/pkk/manage` },
    }));
    expect(await screen.findByText(/periksa email/i)).toBeTruthy();
    expect((screen.getByLabelText('Kata sandi') as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
    expect(auth.rpc).not.toHaveBeenCalled();
  });
  it('reports signup failure without showing a false confirmation or manager form', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Signup disabled' } });
    render(<PkkManage />);
    fireEvent.click(await screen.findByRole('button', { name: /buat akun/i }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'operator@example.org' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'unique-password' } });
    fireEvent.click(screen.getByRole('button', { name: /daftar dan kirim konfirmasi/i }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Gagal mendaftar: Signup disabled');
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
  });
  it('offers email login rather than trusting the legacy browser admin role', async () => {
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    sessionStorage.setItem('rw10_admin_session', JSON.stringify({ role: 'RW' }));
    render(<PkkManage />);
    await waitFor(() => expect(screen.getByRole('button', { name: /masuk/i })).toBeTruthy());
    expect(screen.queryByRole('button', { name: /simpan/i })).toBeNull();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rw@example.org' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'test-password' } });
    auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid credentials' } });
    fireEvent.click(screen.getByRole('button', { name: /masuk/i }));
    await waitFor(() => expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'rw@example.org', password: 'test-password' }));
    sessionStorage.clear();
  });
});
