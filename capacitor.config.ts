import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.musica.audiolab',
  appName: 'Музыка',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#0c0d10',
    allowMixedContent: false,
  },
}

export default config
