import Link from 'next/link';

// Former standalone TP PKK login. Management now lives inside Panel Pengurus,
// so this route only points there and never renders a second login form.
export default function PkkManagePage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6 sm:p-10">
      <h1 className="text-2xl font-bold">Kelola TP PKK sudah pindah</h1>
      <p className="text-slate-700">
        Pengelolaan TP PKK sekarang ada di <strong>Panel Pengurus</strong>. Masuk sebagai Pengurus RW,
        lalu buka menu <strong>Tata Kelola &amp; Konten → Kelola TP PKK</strong>.
      </p>
      <Link href="/" className="inline-block rounded bg-teal-700 px-4 py-2 text-white">
        Ke Portal RW 10 &amp; Panel Pengurus
      </Link>
    </main>
  );
}
