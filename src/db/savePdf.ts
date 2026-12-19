import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { isArabic } from '../i18n/lang';

const FLAG_GRANT_READ_URI_PERMISSION = 1;

/**
 * Makes the report PDF and opens it right away in the phone's PDF viewer, which has its own
 * save and share. With no viewer installed, the share sheet opens instead.
 */
export async function savePdf(html: string, name: string): Promise<boolean> {
  if (Platform.OS === 'android') {
    // The PDF comes back as data: the printer's own file isn't always readable by the app.
    const { base64 } = await Print.printToFileAsync({ html, width: 595, height: 842, base64: true });
    if (!base64) throw new Error('No PDF data');
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    file.create();
    await file.write(base64, { encoding: 'base64' });
    const contentUri = await getContentUriAsync(file.uri);
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/pdf',
        flags: FLAG_GRANT_READ_URI_PERMISSION,
      });
    } catch {
      await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: isArabic ? 'تقريرك الشهري' : 'Your monthly report' });
    }
    return true;
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  return true;
}
