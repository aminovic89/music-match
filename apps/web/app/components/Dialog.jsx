'use client';

import { useEffect, useId, useRef } from 'react';
import Icon from './Icon';
import { focusRing } from './Button';

// Fenêtre modale sur <dialog> natif : focus piégé et Échap sont gérés par le
// navigateur. À monter seulement quand elle est ouverte. `busy` empêche de la fermer pendant un envoi.
export default function Dialog({ title, onClose, busy = false, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      // React a déjà retiré le <dialog> : le navigateur ne rend pas le focus.
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-card border border-line bg-surface p-0 text-fg shadow-card backdrop:bg-black/70"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="pt-1.5 text-xl font-semibold tracking-tight text-balance">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fermer"
            className={`-mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg ${focusRing}`}
          >
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
