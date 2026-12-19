// App entry: register the home screen widgets' handler (Android only), then start Expo Router.
import { Platform } from 'react-native';
import 'expo-router/entry';

if (Platform.OS === 'android') {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { registerWidgetTaskHandler } = require('react-native-android-widget');
    const { widgetTaskHandler } = require('./src/widgets/taskHandler');
    /* eslint-enable @typescript-eslint/no-require-imports */
    registerWidgetTaskHandler(widgetTaskHandler);
  } catch {
    // Expo Go has no widget module: the app runs without widgets.
  }
  try {
    // Defines the background update check, so Android can run it while the app is closed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./src/db/appUpdate');
  } catch {
    // Expo Go has no background task module.
  }
}
