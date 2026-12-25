import React from 'react';
import { Modal } from 'react-native';
import { apiClient } from '@music-match/shared';
import DiscoverScreen from '../screens/DiscoverScreen';
import ConversationScreen from '../screens/ConversationScreen';
import DeleteAccount from '../components/DeleteAccount';
import { render, flush, control, hasText, press, type } from '../testUtils';

jest.mock('@music-match/shared', () => ({
  apiClient: { getDiscover: jest.fn(), blockUser: jest.fn(), reportUser: jest.fn(), deleteAccount: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

const CANDIDATES = [
  { id: 'u1', first_name: 'Inès', age: 27, score: 0.4, top_artists: [], top_moods: [] },
  { id: 'u2', first_name: 'Karim', age: 31, score: 0.3, top_artists: [], top_moods: [] },
];

beforeEach(() => jest.resetAllMocks());

describe('Signaler ou bloquer', () => {
  it('signale depuis la découverte (motif obligatoire) puis passe au profil suivant', async () => {
    apiClient.getDiscover.mockResolvedValue({ candidates: CANDIDATES });
    apiClient.reportUser.mockResolvedValue({});
    const r = await render(<DiscoverScreen />);
    await flush();
    await press(control(r.root, 'button', 'Signaler ou bloquer'));
    expect(control(r.root, 'button', 'Signaler et bloquer').props.disabled).toBe(true);

    await press(control(r.root, 'radio', 'Spam ou arnaque'));
    await type(r.root, 'Précisions (facultatif)', 'lien louche');
    await press(control(r.root, 'button', 'Signaler et bloquer'));
    await flush();

    expect(apiClient.reportUser).toHaveBeenCalledWith('u1', 'spam', 'lien louche');
    expect(hasText(r.root, 'Karim, 31')).toBe(true);
    expect(r.root.findAllByType(Modal)).toHaveLength(0);
    r.unmount();
  });

  it('garde le panneau ouvert et affiche l\'erreur si le blocage échoue', async () => {
    apiClient.getDiscover.mockResolvedValue({ candidates: CANDIDATES });
    apiClient.blockUser.mockRejectedValue(new Error('Serveur indisponible'));
    const r = await render(<DiscoverScreen />);
    await flush();
    await press(control(r.root, 'button', 'Signaler ou bloquer'));
    await press(control(r.root, 'button', 'Bloquer sans signaler'));
    await flush();
    expect(hasText(r.root, 'Serveur indisponible')).toBe(true);
    expect(hasText(r.root, 'Inès, 27')).toBe(true);
    r.unmount();
  });

  it('bloque depuis une conversation', async () => {
    apiClient.blockUser.mockResolvedValue({});
    const onBlocked = jest.fn();
    const r = await render(
      <ConversationScreen peer={{ id: 'u1', first_name: 'Inès' }} currentUserId="me" onBlocked={onBlocked} />
    );
    await press(control(r.root, 'button', 'Signaler ou bloquer Inès'));
    await press(control(r.root, 'button', 'Bloquer sans signaler'));
    await flush();
    expect(apiClient.blockUser).toHaveBeenCalledWith('u1');
    expect(onBlocked).toHaveBeenCalledTimes(1);
    r.unmount();
  });
});

describe('Supprimer mon compte', () => {
  it('demande le mot de passe et ne ferme la session qu\'après succès', async () => {
    const onDeleted = jest.fn();
    const r = await render(<DeleteAccount hasPassword onDeleted={onDeleted} />);
    await press(control(r.root, 'button', 'Supprimer mon compte'));
    expect(control(r.root, 'button', 'Supprimer définitivement').props.disabled).toBe(true);

    await type(r.root, 'Mot de passe', 'faux');
    apiClient.deleteAccount.mockRejectedValueOnce(new Error('Mot de passe incorrect'));
    await press(control(r.root, 'button', 'Supprimer définitivement'));
    await flush();
    expect(hasText(r.root, 'Mot de passe incorrect')).toBe(true);
    expect(onDeleted).not.toHaveBeenCalled();

    await type(r.root, 'Mot de passe', 'bon');
    apiClient.deleteAccount.mockResolvedValueOnce({ deleted: true });
    await press(control(r.root, 'button', 'Supprimer définitivement'));
    await flush();
    expect(apiClient.deleteAccount).toHaveBeenLastCalledWith('bon');
    expect(onDeleted).toHaveBeenCalledTimes(1);
    r.unmount();
  });

  it('ne demande pas de mot de passe à un compte qui n\'en a pas', async () => {
    const r = await render(<DeleteAccount hasPassword={false} />);
    await press(control(r.root, 'button', 'Supprimer mon compte'));
    expect(hasText(r.root, 'Mot de passe')).toBe(false);
    expect(control(r.root, 'button', 'Supprimer définitivement').props.disabled).toBe(false);
    r.unmount();
  });
});
