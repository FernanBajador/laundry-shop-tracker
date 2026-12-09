import { Shirt } from 'lucide-react';

export default function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
        <Shirt className="h-7 w-7" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Laundry Shop Pick-Up &amp; Order Tracker
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        Frontend scaffold initialized with React, Vite, TypeScript, Tailwind CSS, and Supabase.
      </p>
    </main>
  );
}
