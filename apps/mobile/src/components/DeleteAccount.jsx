import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { apiClient } from '@music-match/shared';
import { spacing, typography } from '../theme';
import FormAlert from './Alert';
import Button from './Button';
import Section from './Section';
import Sheet from './Sheet';
import { PasswordField } from './TextField';

// Suppression définitive du compte (exigée par l'App Store et Google Play),
// avec mot de passe quand le compte en a un. `onDeleted` : fermer la session.
export default function DeleteAccount({ hasPassword, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const close = () => {
    setOpen(false);
    setPassword('');
    setError(null);
  };

  const handleDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.deleteAccount(password);
      onDeleted?.();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Section title="Supprimer mon compte">
      <Text style={typography.subtitle}>
        Ton profil, ta photo, ta musique, tes matchs et tes messages sont effacés définitivement.
      </Text>
      <Button title="Supprimer mon compte" variant="secondary" onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Supprimer ton compte ?" onClose={close} busy={busy}>
          <Text style={typography.subtitle}>
            {"C'est immédiat et irréversible : nous ne pourrons rien récupérer."}
          </Text>
          {hasPassword ? (
            <PasswordField
              label="Mot de passe"
              value={password}
              onChangeText={setPassword}
              autoComplete="current-password"
              textContentType="password"
            />
          ) : null}
          <FormAlert message={error} />
          <View style={styles.actions}>
            <Button
              title="Supprimer définitivement"
              variant="danger"
              onPress={handleDelete}
              loading={busy}
              disabled={hasPassword && !password}
            />
            <Button title="Garder mon compte" variant="secondary" onPress={close} disabled={busy} />
          </View>
        </Sheet>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.md } });
