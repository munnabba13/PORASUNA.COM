export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-3xl text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          🚀 PORASUNA Enterprise v1.0
        </div>
        <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-slate-900 dark:text-white">
          পড়াশোনা <span className="text-emerald-600 dark:text-emerald-400">PORASUNA</span>
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-300">
          বাংলাদেশের শিক্ষার্থীদের জন্য তৈরি নেক্সট-জেনারেশন এডটেক এলএমএস এবং শিক্ষা কমার্স প্ল্যাটফর্ম।
        </p>
        <div className="flex flex-wrap justify-center gap-4 pt-4">
          <a
            href="/login"
            className="px-6 py-3 rounded-lg font-medium bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-sm"
          >
            লগইন করুন
          </a>
          <a
            href="/courses"
            className="px-6 py-3 rounded-lg font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white transition shadow-sm"
          >
            কোর্স ব্রাউজ করুন
          </a>
        </div>
      </div>
    </main>
  );
}

