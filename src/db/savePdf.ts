import { Directory, File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/**
 * Saves the report HTML as a PDF file. Android: into a folder you pick (Downloads, say).
 * iOS: the share sheet ("Save to Files"). Returns false if you backed out of the folder picker.
 */
export async function savePdf(html: string, name: string): Promise<boolean> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  if (Platform.OS === 'android') {
    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return false; // picker closed
    }
    folder.createFile(name, 'application/pdf').write(await new File(uri).bytes());
    return true;
  }
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  return true;
}
