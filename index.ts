// App entry: register what Android runs without a screen (widgets, a new SMS), then start Expo Router.
import { AppRegistry, Platform } from 'react-native';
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
  // Started by modules/sms-reader when an SMS arrives, with the message. Loaded only then.
  AppRegistry.registerHeadlessTask('SmsArrived', () => async (message) => (await import('./src/db/smsSync')).smsArrived(message));
  try {
    // Defines the background update check, so Android can run it while the app is closed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./src/db/appUpdate');
  } catch {
    // Expo Go has no background task module.
  }
}
