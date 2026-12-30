import React, { useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearIssues, getIssues, subscribe } from '../jsonValidation/remote/diagnostics';

export const ConfigurationDiagnostics = () => {
  const issues = useSyncExternalStore(subscribe, getIssues);
  const [open, setOpen] = useState(false);
  const { top, bottom } = useSafeAreaInsets();
  if (!__DEV__ || !issues.length) return null;

  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        testID="open-config-errors"
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={[styles.badge, { top: top + 8 }]}
      >
        <Text style={styles.button}>DEV · Konfiguration ({issues.length})</Text>
      </Pressable>
      <Modal visible={open} onRequestClose={close} animationType="slide">
        <View style={[styles.panel, { paddingTop: top + 16, paddingBottom: bottom + 16 }]}>
          <Text style={styles.heading}>Konfigurationsfehler</Text>
          <ScrollView>
            {[...issues].reverse().map(({ path, expected, received, fallback }) => (
              <View key={path} style={styles.row}>
                <Text selectable style={styles.path}>
                  {path}
                </Text>
                <Text style={styles.detail}>
                  Erwartet: {expected} · Erhalten: {received}
                </Text>
                <Text style={styles.detail}>
                  {fallback === 'previous' ? 'Letzter gültiger Wert' : 'Standard oder ausgelassen'}
                </Text>
              </View>
            ))}
          </ScrollView>
          <View style={styles.actions}>
            <Pressable
              testID="clear-config-errors"
              accessibilityRole="button"
              onPress={() => {
                close();
                clearIssues();
              }}
            >
              <Text style={styles.button}>Liste leeren</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={close}>
              <Text style={styles.button}>Schließen</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
};

const colors = {
  badge: '#962b16',
  background: '#151922',
  title: 'white',
  divider: '#445063',
  path: '#ffb09d',
  detail: '#e4ebf5'
};
const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: 10,
    zIndex: 1000,
    elevation: 8,
    backgroundColor: colors.badge,
    borderRadius: 8
  },
  panel: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 18 },
  heading: { fontSize: 21, fontWeight: '700', color: colors.title, marginBottom: 12 },
  row: { paddingVertical: 14, borderTopColor: colors.divider, borderTopWidth: 1, gap: 5 },
  path: { fontWeight: '600', color: colors.path },
  detail: { color: colors.detail },
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  button: { fontWeight: '600', color: colors.title, padding: 12 }
});
