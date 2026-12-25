'use client';

import { useEffect, useState } from 'react';
import { Spinner } from './Button';
import Icon from './Icon';
import { API } from './chat/chatApi';

// L'API gratuite se met en veille après 15 min sans visite et met environ
// 50 s à repartir. Ce composant la réveille dès l'ouverture du site (page
// d'accueil comprise) et prévient si la réponse tarde.
const SLOW_MS = 3_000;
const GIVE_UP_MS = 120_000;
const RETRY_MS = 5_000;
// Retour sur un onglet laissé en arrière-plan : l'API a pu se rendormir.
const STALE_MS = 10 * 60_000;

export default function ServerWakeNotice() {
  const [status, setStatus] = useState('ok'); // 'ok' | 'waking' | 'down'

  useEffect(() => {
    let stopped = false;
    let running = false;
    let lastOk = 0;
    let retry;
    let slow;
    let giveUp;

    const clear = () => [retry, slow, giveUp].forEach(clearTimeout);

    const ping = async () => {
      try {
        const res = await fetch(`${API}/health`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (stopped) return;
        clear();
        running = false;
        lastOk = Date.now();
        setStatus('ok');
      } catch {
        if (!stopped) retry = setTimeout(ping, RETRY_MS);
      }
    };

    const start = () => {
      if (running) return;
      running = true;
      slow = setTimeout(() => setStatus('waking'), SLOW_MS);
      giveUp = setTimeout(() => setStatus('down'), GIVE_UP_MS);
      ping();
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastOk > STALE_MS) start();
    };

    start();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clear();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    // Région toujours montée, pour que l'apparition du message soit annoncée.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      {status !== 'ok' && (
        <p className="flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-surface-2 px-4 py-3 text-sm text-fg shadow-card">
          {status === 'waking' ? <Spinner className="shrink-0" /> : <Icon name="alert" className="size-5 shrink-0 text-danger" />}
          {status === 'waking'
            ? 'Le serveur se réveille… Cela peut prendre une minute.'
            : 'Le serveur ne répond pas. Réessaie dans quelques minutes.'}
        </p>
      )}
    </div>
  );
}
