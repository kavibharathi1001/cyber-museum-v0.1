'use client';

import dynamic from 'next/dynamic';

const CyberMuseumExperience = dynamic(
  () => import('@/components/CyberMuseumExperience'),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#04070d] text-slate-200 gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
        <p className="font-mono-code text-xs tracking-widest text-cyan-300 uppercase">
          Initializing 3D Cyber Museum Rotunda...
        </p>
      </div>
    ),
  }
);

export default function HomePage() {
  return <CyberMuseumExperience />;
}
