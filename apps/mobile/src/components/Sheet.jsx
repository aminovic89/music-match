import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontSize, fontWeight, lineHeight, radius, spacing } from '../theme';
import IconButton from './IconButton';

// Panneau modal en bas d'écran, miroir de apps/web/app/components/Dialog.jsx.
// À monter seulement quand il est ouvert. onRequestClose = retour Android.
// `busy` empêche de le fermer pendant un envoi.
export default function Sheet({ title, onClose, busy = false, children }) {
  const insets = useSafeAreaInsets();
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessible={false}
          importantForAccessibility="no"
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { marginTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.lg }]}
        >
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <IconButton glyph="✕" accessibilityLabel="Fermer" onPress={close} disabled={busy} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.7)' },
  sheet: {
    flexShrink: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.gutter,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: Platform.OS === 'web' ? 0 : 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.xl,
    lineHeight: lineHeight.xl,
    fontWeight: fontWeight.semibold,
  },
  content: { gap: spacing.lg, paddingBottom: spacing.sm },
});
