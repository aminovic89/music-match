'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import FormAlert from './Alert';
import Avatar from './Avatar';
import Button, { buttonClasses } from './Button';
import Compatibility from './Compatibility';
import Dialog from './Dialog';
import Icon from './Icon';
import SafetyDialog from './SafetyDialog';
import { LoadingState } from './States';
import TasteChips from './TasteChips';
import { apiGet } from './chat/chatApi';

const without = (items, shared) => (items ?? []).filter((x) => !(shared ?? []).includes(x));

/**
 * Fiche d'une personne matchée.
 * @param {{ id: string, first_name: string }} user
 * @param {() => void} onClose
 * @param {() => void} onBlocked  La personne vient d'être bloquée : la retirer de l'écran.
 * @param {boolean} [canWrite]    Affiche "Écrire" (inutile depuis la conversation).
 */
export default function MatchProfileDialog({ user, onClose, onBlocked, canWrite = false }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [safetyOpen, setSafetyOpen] = useState(false);

  useEffect(() => {
    let stale = false;
    apiGet(`/api/matching/matches/${encodeURIComponent(user.id)}`)
      .then((data) => !stale && setProfile(data.profile))
      .catch((err) => !stale && setError(err.message));
    return () => {
      stale = true;
    };
  }, [user.id]);

  if (safetyOpen) return <SafetyDialog user={user} onClose={onClose} onDone={onBlocked} />;

  return (
    <Dialog title={`Profil de ${user.first_name}`} onClose={onClose}>
      <FormAlert id="match-profile-error" message={error} />
      {!profile && !error && <LoadingState label="Chargement du profil…" />}
      {profile && (
        <>
          <div className="flex flex-col items-center gap-3 text-center">
            <Avatar avatarUrl={profile.avatar_url} firstName={profile.first_name} size={128} ring />
            <div className="min-w-0 max-w-full">
              <p className="text-2xl font-semibold tracking-tight break-words text-fg">
                {profile.first_name}, {profile.age}
              </p>
              {profile.city && <p className="mt-0.5 text-sm break-words text-muted">{profile.city}</p>}
            </div>
          </div>

          <Compatibility score={profile.score} />

          <TasteChips candidate={{ shared_artists: profile.shared_artists, shared_moods: profile.shared_moods }} />
          <TasteChips
            candidate={{
              top_artists: without(profile.top_artists, profile.shared_artists),
              top_moods: without(profile.top_moods, profile.shared_moods),
            }}
          />
        </>
      )}
      <div className="flex flex-col gap-2">
        {canWrite && (
          <Link href={`/messages?u=${encodeURIComponent(user.id)}`} className={buttonClasses()}>
            <Icon name="chat" />
            Écrire à {user.first_name}
          </Link>
        )}
        <Button variant="ghost" onClick={() => setSafetyOpen(true)} className="text-sm">
          <Icon name="flag" className="size-4" />
          Signaler ou bloquer
        </Button>
      </div>
    </Dialog>
  );
}
