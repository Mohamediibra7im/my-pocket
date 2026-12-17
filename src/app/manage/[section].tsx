import { Redirect, useLocalSearchParams } from 'expo-router';
import { SettingsSection, sectionTitles, type SettingsSectionKey } from '../../components/SettingsSection';

/** /manage/sources, /manage/accounts, /manage/reminders, /manage/split */
export default function ManageSection() {
  const { section } = useLocalSearchParams<{ section: string }>();
  if (!(section in sectionTitles)) return <Redirect href="/settings" />;
  return <SettingsSection section={section as SettingsSectionKey} />;
}
