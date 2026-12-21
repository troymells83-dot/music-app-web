# Музыка · Audio Lab

Локальный аудио- и видеоплеер на React, TypeScript, Vite и Tailwind CSS. Файлы и записи не отправляются на сервер.

## Запуск и упаковка

```sh
npm install
npm run dev
npm run build
```

Для production-просмотра выполните `npm run preview`. PWA устанавливается в поддерживаемом браузере по HTTPS или localhost. Android-проект уже подготовлен; после установки Android Studio и SDK запускайте `npm run android:sync` или `npm run android:debug`. Debug APK появится в `android/app/build/outputs/apk/debug/`.

Для деплоя на Vercel подключите репозиторий: настройки сборки, папка `dist`, Node.js 24 и fallback для SPA заданы в `vercel.json`.

В браузере/WebView ОС может приостановить запись при выключенном экране. Для системной записи предусмотрен хук `window.NATIVE_RECORDER`.

## Структура приложения

- `src/MusicApp.tsx` — плеер, запись, очередь и плейлисты.
- `src/components/Equalizer.tsx`, `src/components/Visualizer.tsx` — DSP-интерфейс и FFT-визуализация.
- `src/lib/audioEngine.ts` — Web Audio API, EQ, bass shelf и лимитер.
- `src/lib/frequency.ts`, `src/lib/settings.ts` — частоты, пресеты и настройки.
- `src/lib/recordings.ts` — черновики в IndexedDB.
- `public/manifest.webmanifest`, `public/sw.js` — PWA.
- `capacitor.config.ts` — APK-обёртка.

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
