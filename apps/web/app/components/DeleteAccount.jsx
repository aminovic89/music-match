'use client';

import { useState } from 'react';
import Button from './Button';
import Dialog from './Dialog';
import FormAlert from './Alert';
import Section from './Section';
import { PasswordField } from './TextField';
import { API, getToken } from './chat/chatApi';

// Suppression définitive du compte, avec mot de passe quand le compte en a un.
export default function DeleteAccount({ hasPassword }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const close = () => {
    setOpen(false);
    setPassword('');
    setError(null);
  };

  const handleDelete = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/users/me`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Erreur ${res.status}`);
      }
      localStorage.removeItem('mm_token');
      // Rechargement complet : coupe aussi le socket du chat.
      window.location.replace('/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Section title="Supprimer mon compte">
      <p className="text-sm leading-relaxed text-muted">
        Ton profil, ta photo, ta musique, tes matchs et tes messages sont effacés définitivement.
      </p>
      <Button variant="secondary" fullWidth={false} onClick={() => setOpen(true)} className="self-start text-danger">
        Supprimer mon compte
      </Button>

      {open && (
        <Dialog title="Supprimer ton compte ?" onClose={close} busy={busy}>
          <form onSubmit={handleDelete} className="flex flex-col gap-5">
            <p className="text-sm leading-relaxed text-muted">
              C&apos;est immédiat et irréversible : nous ne pourrons rien récupérer.
            </p>
            {hasPassword && (
              <PasswordField
                label="Mot de passe"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
            <FormAlert id="delete-account-error" message={error} />
            <div className="flex flex-col gap-3">
              <Button type="submit" variant="danger" loading={busy}>
                Supprimer définitivement
              </Button>
              <Button variant="secondary" onClick={close} disabled={busy}>
                Garder mon compte
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </Section>
  );
}
