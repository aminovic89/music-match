'use client';

import { useId, useState } from 'react';
import Button from './Button';
import Dialog from './Dialog';
import FormAlert from './Alert';
import { focusRing } from './Button';
import { API, getToken } from './chat/chatApi';

// Mêmes motifs que l'API (services/moderation.js) et le mobile.
const REASONS = [
  { id: 'fake_profile', label: 'Faux profil' },
  { id: 'harassment', label: 'Harcèlement ou menaces' },
  { id: 'inappropriate', label: 'Contenu ou propos déplacés' },
  { id: 'minor', label: 'Semble avoir moins de 18 ans' },
  { id: 'spam', label: 'Spam ou arnaque' },
  { id: 'other', label: 'Autre raison' },
];

async function post(path, body) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(body || {}),
    });
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifie ta connexion.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Erreur ${res.status}`);
  }
}

/**
 * Signaler et/ou bloquer une personne. Signaler bloque toujours.
 * @param {{ id: string, first_name: string }} user
 * @param {() => void} onClose
 * @param {() => void} onDone  La personne est bloquée : la retirer de l'écran.
 */
export default function SafetyDialog({ user, onClose, onDone }) {
  const groupName = useId();
  const detailsId = useId();
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const run = async (action) => {
    setBusy(action);
    setError(null);
    try {
      const base = `/api/users/${encodeURIComponent(user.id)}`;
      if (action === 'report') await post(`${base}/report`, { reason, details });
      else await post(`${base}/block`);
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(null);
    }
  };

  return (
    <Dialog title={`Signaler ou bloquer ${user.first_name}`} onClose={onClose} busy={!!busy}>
      <p className="text-sm leading-relaxed text-muted">
        Dans les deux cas, vous ne vous verrez plus et votre conversation disparaît. {user.first_name} ne
        reçoit aucune notification. Le blocage est définitif.
      </p>

      <fieldset className="flex flex-col">
        <legend className="mb-2 text-sm font-medium text-fg">Pourquoi signaler ?</legend>
        {REASONS.map((r) => (
          <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-base text-fg hover:bg-surface-2">
            <input
              type="radio"
              name={groupName}
              value={r.id}
              checked={reason === r.id}
              onChange={() => setReason(r.id)}
              className={`size-5 accent-accent ${focusRing}`}
            />
            {r.label}
          </label>
        ))}
      </fieldset>

      {reason && (
        <div>
          <label htmlFor={detailsId} className="mb-1.5 block text-sm font-medium text-fg">
            Précisions (facultatif)
          </label>
          <textarea
            id={detailsId}
            rows={3}
            maxLength={1000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className={`block w-full rounded-field border border-line-strong bg-surface-2 px-4 py-3 text-base text-fg ${focusRing}`}
          />
        </div>
      )}

      <FormAlert id="safety-error" message={error} />

      <div className="flex flex-col gap-3">
        <Button onClick={() => run('report')} disabled={!reason || !!busy} loading={busy === 'report'}>
          Signaler et bloquer
        </Button>
        <Button variant="secondary" onClick={() => run('block')} disabled={!!busy} loading={busy === 'block'}>
          Bloquer sans signaler
        </Button>
      </div>
    </Dialog>
  );
}
