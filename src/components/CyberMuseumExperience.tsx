'use client';

import { useEffect, useRef } from 'react';
import { createIcons, icons } from 'lucide';
import { MUSEUM_SHELL_HTML } from './museumShellHtml';
import { initMuseumEngine } from '@/lib/initMuseumEngine';

export default function CyberMuseumExperience() {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const refreshIcons = () => {
      createIcons({ icons });
    };

    const cleanup = initMuseumEngine(refreshIcons);

    return () => {
      cleanup();
      initializedRef.current = false;
    };
  }, []);

  return <div id="cyber-museum-root" dangerouslySetInnerHTML={{ __html: MUSEUM_SHELL_HTML }} />;
}
