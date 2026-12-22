import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voomcut.editor',
  appName: 'Voomcut',
  webDir: 'dist',
  backgroundColor: '#FFFFFF',
  android: {
    allowMixedContent: false,
    backgroundColor: '#FFFFFF',
    adjustMarginsForEdgeToEdge: 'auto',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#FFFFFF',
    scheme: 'Voomcut',
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
      overlaysWebView: false,
    },
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      showSpinner: false,
    },
  },
};

export default config;
