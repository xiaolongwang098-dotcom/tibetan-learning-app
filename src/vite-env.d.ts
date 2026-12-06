/// <reference types="vite/client" />

interface Window {
  __bodyigHandleBack?: () => boolean;
  BodyigNative?: {
    exportBackupFile: (filename: string, jsonContent: string) => boolean;
    setDarkAppearance?: (dark: boolean) => void;
    setQuizKeyboardVisible?: (visible: boolean) => void;
  };
  Capacitor?: unknown;
}
