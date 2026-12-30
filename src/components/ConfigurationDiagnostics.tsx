import React, { useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearIssues, getIssues, subscribe } from '../jsonValidation/remote/diagnostics';

const resolution = {
  previous: 'Letzter gültiger Wert',
  default: 'Standard oder ausgelassen',
  observed: 'Nur geprüft · keine automatische Korrektur'
};

const ConfigurationPath = ({ path }: { path: string }) => {
  const parts = path.split('.');
  const field = parts.pop();
  const segments = parts.map((part, index) => ({
    part,
    prefix: parts.slice(0, index + 1).join('.')
  }));
  return (
    <View accessible accessibilityLabel={path} style={styles.path}>
      {segments.map(({ part, prefix }) => (
        <Text key={prefix} style={styles.part}>
          {part} ›
        </Text>
      ))}
      <Text style={styles.field}>{field}</Text>
    </View>
  );
};

export const ConfigurationDiagnostics = () => {
  const issues = useSyncExternalStore(subscribe, getIssues);
  const [open, setOpen] = useState(false);
  const { top, bottom, left, right } = useSafeAreaInsets();
  if (!__DEV__ || !issues.length) return null;

  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        testID="open-config-errors"
        accessibilityRole="button"
        accessibilityLabel={`Konfigurationsfehler anzeigen (${issues.length})`}
        style={[styles.badge, { bottom: bottom + 64, left: left + 12 }]}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.dev}>DEV</Text>
        <Text style={styles.count}>{issues.length} Fehler</Text>
      </Pressable>
      <Modal visible={open} onRequestClose={close} animationType="slide">
        <View
          style={[
            styles.panel,
            {
              paddingTop: top + 16,
              paddingBottom: bottom + 8,
              paddingLeft: left + 18,
              paddingRight: right + 18
            }
          ]}
        >
          <Text style={styles.heading} accessibilityRole="header">
            Konfigurationsfehler
          </Text>
          <ScrollView contentContainerStyle={styles.list}>
            {[...issues].reverse().map(({ path, expected, received, fallback }, index) => (
              <View key={path + index} style={styles.row}>
                <ConfigurationPath path={path} />
                <Text style={styles.detail}>Erwartet: {expected}</Text>
                <Text style={styles.detail}>Erhalten: {received}</Text>
                <Text style={styles.resolution}>{resolution[fallback]}</Text>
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
  background: '#111721',
  surface: '#202a39',
  title: '#ffffff',
  muted: '#bbcadf',
  path: '#ffb09d',
  detail: '#e4ebf5',
  resolution: '#9ee6cd'
};
const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    zIndex: 1000,
    elevation: 8,
    backgroundColor: colors.badge,
    borderRadius: 22,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 14
  },
  dev: { color: colors.title, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  count: { color: colors.title, fontWeight: '600' },
  panel: { flex: 1, backgroundColor: colors.background },
  heading: { fontSize: 22, fontWeight: '700', color: colors.title, marginBottom: 18 },
  list: { gap: 12, paddingBottom: 12 },
  row: { padding: 16, borderRadius: 14, backgroundColor: colors.surface, gap: 4 },
  path: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 7,
    rowGap: 5,
    marginBottom: 8
  },
  part: { fontSize: 15, color: colors.muted },
  field: { fontSize: 17, fontWeight: '700', color: colors.path },
  detail: { color: colors.detail, lineHeight: 21 },
  resolution: { color: colors.resolution, marginTop: 6, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  button: { fontWeight: '600', color: colors.title, padding: 14 }
});
