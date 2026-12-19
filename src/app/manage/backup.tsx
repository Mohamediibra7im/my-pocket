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
import { formatDate, formatTime } from '../../core/reminders';
import { plural } from '../../i18n/common';
import { defineStrings } from '../../i18n/lang';

const s = defineStrings({
  en: {
    shareTitle: 'Save your My Pocket backup',
    saveFailed: 'Could not save the backup. Try again.',
    notBackup: 'This file is not a My Pocket backup',
    openFailed: 'Could not open that file.',
    restoreFailed: 'Restoring failed. Nothing was changed.',
    title: 'Backup',
    subtitle: 'Your data lives only on this phone. Keep a copy somewhere safe.',
    saveTitle: 'Save a backup',
    saveHint: 'One file with everything: accounts, movements, subscriptions and settings.',
    saveButton: 'Save backup file',
    saved: (name: string) => `Saved ${name}`,
    restoreTitle: 'Restore',
    restoreHint: 'Replaces everything in the app with a backup file.',
    restoreWarning: 'What’s in the app now will be replaced. Save a backup first if you need it.',
    choose: 'Choose a backup file',
    from: (when: string) => `Backup from ${when}`,
    restoring: 'Restoring…',
    restoreThis: 'Restore this backup',
    confirmTitle: 'Replace everything?',
    confirmBody:
      'All movements, accounts, subscriptions and settings in the app now are replaced by this backup. Save a backup first if you might need them.',
    replace: 'Replace',
  },
  ar: {
    shareTitle: 'احفظ نسخة محفظتي الاحتياطية',
    saveFailed: 'تعذّر حفظ النسخة الاحتياطية. حاول مرة أخرى.',
    notBackup: 'هذا الملف ليس نسخة احتياطية من محفظتي',
    openFailed: 'تعذّر فتح هذا الملف.',
    restoreFailed: 'فشلت الاستعادة. لم يتغير شيء.',
    title: 'النسخ الاحتياطي',
    subtitle: 'بياناتك موجودة على هذا الهاتف فقط. احتفظ بنسخة في مكان آمن.',
    saveTitle: 'حفظ نسخة احتياطية',
    saveHint: 'ملف واحد فيه كل شيء: الحسابات والحركات والاشتراكات والإعدادات.',
    saveButton: 'حفظ ملف النسخة الاحتياطية',
    saved: (name: string) => `تم حفظ ${name}`,
    restoreTitle: 'الاستعادة',
    restoreHint: 'يستبدل كل ما في التطبيق بملف نسخة احتياطية.',
    restoreWarning: 'سيُستبدل كل ما في التطبيق الآن. احفظ نسخة احتياطية أولًا إن كنت تحتاجه.',
    choose: 'اختيار ملف نسخة احتياطية',
    from: (when: string) => `نسخة احتياطية من ${when}`,
    restoring: 'جارٍ الاستعادة…',
    restoreThis: 'استعادة هذه النسخة',
    confirmTitle: 'استبدال كل شيء؟',
    confirmBody:
      'كل الحركات والحسابات والاشتراكات والإعدادات الموجودة الآن في التطبيق ستُستبدل بهذه النسخة. احفظ نسخة احتياطية أولًا إن كنت قد تحتاجها.',
    replace: 'استبدال',
  },
});

/** "17 Dec 2026, 9:05 PM" in this phone's time, with Western digits in both languages. */
function backupTime(iso: string) {
  const d = new Date(iso);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${formatDate(day)}, ${formatTime(d.getHours() * 60 + d.getMinutes())}`;
}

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
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: s.shareTitle });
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
      setError(s.saveFailed);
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
        return setError(s.notBackup);
      }
      const check = checkBackup(data, SCHEMA_VERSION);
      if (!check.ok) return setError(check.error);
      setPending(check.backup);
    } catch {
      setError(s.openFailed);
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
      setError(s.restoreFailed);
      setBusy(false);
    }
  }

  const count = (b: Backup) => b.tables.transactions.filter((t) => t.kind !== 'allocation' && !t.parent_id).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page}>
        <SubHeader title={s.title} subtitle={s.subtitle} />
        <View style={styles.body}>
          <Section title={s.saveTitle} hint={s.saveHint}>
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
                <Text style={[styles.buttonText, { color: theme.background }]}>{s.saveButton}</Text>
              </Pressable>
              {saved && (
                <Appear style={styles.note}>
                  <ShieldCheck color={theme.success} size={16} />
                  <Text style={[styles.noteText, { color: theme.success }]}>{s.saved(saved)}</Text>
                </Appear>
              )}
            </Card>
          </Section>

          <Section title={s.restoreTitle} hint={s.restoreHint}>
            <Card plain>
              <View style={styles.note}>
                <TriangleAlert color={theme.warning} size={16} />
                <Text style={[styles.noteText, { color: theme.warning }]}>
                  {s.restoreWarning}
                </Text>
              </View>
              <Pressable
                onPress={choose}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => [styles.outline, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
              >
                <FileUp color={theme.text} size={18} />
                <Text style={[styles.buttonText, { color: theme.text }]}>{s.choose}</Text>
              </Pressable>
              <FieldError message={error} />
              {pending && (
                <Appear style={{ gap: 10 }}>
                  <Text style={[styles.summary, { color: theme.text }]}>
                    {s.from(backupTime(pending.exportedAt))}
                  </Text>
                  <Text style={[styles.summaryDetail, { color: theme.muted }]}>
                    {[
                      plural(
                        count(pending),
                        { one: 'movement', many: 'movements' },
                        { one: 'حركة واحدة', two: 'حركتان', few: 'حركات', many: 'حركة' },
                      ),
                      plural(
                        pending.tables.subscriptions.length,
                        { one: 'subscription', many: 'subscriptions' },
                        { one: 'اشتراك واحد', two: 'اشتراكان', few: 'اشتراكات', many: 'اشتراك' },
                      ),
                      plural(
                        pending.tables.sources.length,
                        { one: 'card or wallet', many: 'cards and wallets' },
                        { one: 'بطاقة أو محفظة واحدة', two: 'بطاقتان أو محفظتان', few: 'بطاقات ومحافظ', many: 'بطاقة ومحفظة' },
                      ),
                    ].join(' · ')}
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
                      {busy ? s.restoring : s.restoreThis}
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
        title={s.confirmTitle}
        body={s.confirmBody}
        confirmLabel={s.replace}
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
