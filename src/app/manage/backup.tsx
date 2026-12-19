import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { DatabaseBackup, Download, FileUp, ShieldCheck, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FieldError } from '../../components/FieldError';
import { Appear } from '../../components/motion';
import { Card, PAGE_PADDING, Section, SubHeader, SPACE } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { backupFileName, checkBackup, type Backup } from '../../core/backup';
import { useAccounts } from '../../db/accounts';
import { exportBackup, restoreBackup } from '../../db/backup';
import { SCHEMA_VERSION } from '../../db/schema';
import { fonts, useTheme } from '../../theme';

/** Saves the file: a download in the browser, the share sheet on a phone (Drive, Files, …). */
async function saveFile(name: string, text: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your My Pocket backup' });
}

async function readPicked(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (Platform.OS === 'web') return asset.file ? asset.file.text() : (await fetch(asset.uri)).text();
  return new File(asset.uri).text();
}

export default function BackupScreen() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { reload } = useAccounts();
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      const name = backupFileName();
      await saveFile(name, JSON.stringify(await exportBackup(db), null, 2));
      setSaved(name);
    } catch {
      setError('Could not save the backup. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function choose() {
    setError(null);
    setPending(null);
    setConfirming(false);
    try {
      const text = await readPicked();
      if (text === null) return;
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        return setError('This file is not a My Pocket backup');
      }
      const check = checkBackup(data, SCHEMA_VERSION);
      if (!check.ok) return setError(check.error);
      setPending(check.backup);
    } catch {
      setError('Could not open that file.');
    }
  }

  async function restore() {
    if (!pending) return;
    setConfirming(false);
    setBusy(true);
    try {
      await restoreBackup(db, pending);
      await reload();
      router.replace('/');
    } catch {
      setError('Restoring failed. Nothing was changed.');
      setBusy(false);
    }
  }

  const count = (b: Backup) => b.tables.transactions.filter((t) => t.kind !== 'allocation' && !t.parent_id).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page}>
        <SubHeader title="Backup" subtitle="Your data lives only on this phone. Keep a copy somewhere safe." />
        <View style={styles.body}>
          <Section
            title="Save a backup"
            hint="One file with everything: accounts, movements, subscriptions and settings."
          >
            <Card plain>
              <Pressable
                onPress={save}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: theme.text, opacity: pressed || busy ? 0.8 : 1 },
                ]}
              >
                <Download color={theme.background} size={18} />
                <Text style={[styles.buttonText, { color: theme.background }]}>Save backup file</Text>
              </Pressable>
              {saved && (
                <Appear style={styles.note}>
                  <ShieldCheck color={theme.success} size={16} />
                  <Text style={[styles.noteText, { color: theme.success }]}>Saved {saved}</Text>
                </Appear>
              )}
            </Card>
          </Section>

          <Section title="Restore" hint="Replaces everything in the app with a backup file.">
            <Card plain>
              <View style={styles.note}>
                <TriangleAlert color={theme.warning} size={16} />
                <Text style={[styles.noteText, { color: theme.warning }]}>
                  What’s in the app now will be replaced. Save a backup first if you need it.
                </Text>
              </View>
              <Pressable
                onPress={choose}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => [styles.outline, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
              >
                <FileUp color={theme.text} size={18} />
                <Text style={[styles.buttonText, { color: theme.text }]}>Choose a backup file</Text>
              </Pressable>
              <FieldError message={error} />
              {pending && (
                <Appear style={{ gap: 10 }}>
                  <Text style={[styles.summary, { color: theme.text }]}>
                    Backup from{' '}
                    {new Date(pending.exportedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                  </Text>
                  <Text style={[styles.summaryDetail, { color: theme.muted }]}>
                    {count(pending)} movements · {pending.tables.subscriptions.length} subscriptions ·{' '}
                    {pending.tables.sources.length} cards and wallets
                  </Text>
                  <Pressable
                    onPress={() => setConfirming(true)}
                    disabled={busy}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.outline,
                      {
                        borderColor: theme.danger,
                        opacity: pressed || busy ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.buttonText, { color: theme.danger }]}>
                      {busy ? 'Restoring…' : 'Restore this backup'}
                    </Text>
                  </Pressable>
                </Appear>
              )}
            </Card>
          </Section>
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={confirming}
        Icon={DatabaseBackup}
        title="Replace everything?"
        body="All movements, accounts, subscriptions and settings in the app now are replaced by this backup. Save a backup first if you might need them."
        confirmLabel="Replace"
        onCancel={() => setConfirming(false)}
        onConfirm={restore}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  button: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outline: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 15 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  noteText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  summary: { fontFamily: fonts.medium, fontSize: 14 },
  summaryDetail: { fontFamily: fonts.regular, fontSize: 13 },
});
