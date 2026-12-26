'use client';

import { useEffect, useState } from 'react';
import FormAlert from './Alert';
import Avatar from './Avatar';
import Button from './Button';
import Dialog from './Dialog';
import Section from './Section';
import { apiGet, apiSend } from './chat/chatApi';

// Personnes que l'utilisateur a bloquées (ou signalées), avec déblocage.
export default function BlockedUsers() {
  const [users, setUsers] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  useEffect(() => {
    apiGet('/api/users/me/blocks')
      .then((data) => setUsers(data.users))
      .catch((err) => setLoadError(err.message));
  }, []);

  const open = (user) => {
    setDone(null);
    setError(null);
    setSelected(user);
  };

  const unblock = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiSend('DELETE', `/api/users/${encodeURIComponent(selected.id)}/block`);
      setUsers((list) => list.filter((u) => u.id !== selected.id));
      setDone(`Tu as débloqué ${selected.first_name}`);
      setSelected(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Personnes bloquées">
      <FormAlert id="blocked-load-error" message={loadError} />
      <FormAlert id="blocked-success" tone="success" message={done} />
      {users?.length === 0 && !done && <p className="text-sm text-muted">Tu n&apos;as bloqué personne.</p>}
      {users?.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface">
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-3 p-3">
              <Avatar avatarUrl={user.avatar_url} firstName={user.first_name} size={40} />
              <p className="min-w-0 flex-1 truncate font-medium text-fg">{user.first_name}</p>
              <Button
                variant="secondary"
                fullWidth={false}
                onClick={() => open(user)}
                aria-label={`Débloquer ${user.first_name}`}
              >
                Débloquer
              </Button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <Dialog title={`Débloquer ${selected.first_name} ?`} onClose={() => setSelected(null)} busy={busy}>
          <p className="text-sm leading-relaxed text-muted">
            Vous pourrez de nouveau vous voir. Si vous aviez un match, votre conversation réapparaît des deux côtés.
            Un signalement déjà envoyé reste enregistré.
          </p>
          <FormAlert id="unblock-error" message={error} />
          <div className="flex flex-col gap-3">
            <Button onClick={unblock} loading={busy}>
              Débloquer
            </Button>
            <Button variant="secondary" onClick={() => setSelected(null)} disabled={busy}>
              Annuler
            </Button>
          </div>
        </Dialog>
      )}
    </Section>
  );
}
