import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { apiClient } from '@music-match/shared';
import { spacing, typography } from '../theme';
import FormAlert from './Alert';
import Button from './Button';
import { RadioCard, RadioGroup } from './Choice';
import Sheet from './Sheet';
import TextField from './TextField';

// Mêmes motifs que l'API (services/moderation.js) et le web.
const REASONS = [
  { id: 'fake_profile', label: 'Faux profil' },
  { id: 'harassment', label: 'Harcèlement ou menaces' },
  { id: 'inappropriate', label: 'Contenu ou propos déplacés' },
  { id: 'minor', label: 'Semble avoir moins de 18 ans' },
  { id: 'spam', label: 'Spam ou arnaque' },
  { id: 'other', label: 'Autre raison' },
];

/**
 * Signaler et/ou bloquer une personne. Signaler bloque toujours.
 * Miroir de apps/web/app/components/SafetyDialog.jsx.
 * `onDone` : la personne est bloquée, la retirer de l'écran.
 */
export default function SafetySheet({ user, onClose, onDone }) {
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const run = async (action) => {
    setBusy(action);
    setError(null);
    try {
      if (action === 'report') await apiClient.reportUser(user.id, reason, details);
      else await apiClient.blockUser(user.id);
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(null);
    }
  };

  return (
    <Sheet title={`Signaler ou bloquer ${user.first_name}`} onClose={onClose} busy={!!busy}>
      <Text style={typography.subtitle}>
        {`Dans les deux cas, vous ne vous verrez plus et votre conversation disparaît. ${user.first_name} ne reçoit aucune notification. Tu pourras débloquer cette personne depuis ton profil, sur le site web.`}
      </Text>
      <RadioGroup label="Pourquoi signaler ?" style={styles.reasons}>
        {REASONS.map((r) => (
          <RadioCard key={r.id} title={r.label} selected={reason === r.id} onPress={() => setReason(r.id)} />
        ))}
      </RadioGroup>
      {reason ? (
        <TextField
          label="Précisions (facultatif)"
          value={details}
          onChangeText={setDetails}
          maxLength={1000}
          multiline
        />
      ) : null}
      <FormAlert message={error} />
      <View style={styles.actions}>
        <Button
          title="Signaler et bloquer"
          onPress={() => run('report')}
          disabled={!reason || !!busy}
          loading={busy === 'report'}
        />
        <Button
          title="Bloquer sans signaler"
          variant="secondary"
          onPress={() => run('block')}
          disabled={!!busy}
          loading={busy === 'block'}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  reasons: { gap: spacing.sm },
  actions: { gap: spacing.md },
});
