import { Linking } from 'react-native';

// La page de confidentialité vit sur le web : une seule version à tenir à jour.
const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL || 'https://music-match-web-ebon.vercel.app';

export const PRIVACY_URL = `${WEB_URL}/confidentialite`;
export const openPrivacy = () => Linking.openURL(PRIVACY_URL).catch(() => {});
