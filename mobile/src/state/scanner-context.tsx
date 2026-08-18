import * as React from 'react';

import {
  DEFAULT_SCANNER_SETTINGS,
  type ScannerRenderMode,
  type ScannerSettings,
} from '@/types/scanner';

type ScannerContextValue = {
  settings: ScannerSettings;
  captureNonce: number;
  unlockNonce: number;
  disclosureAccepted: boolean;
  updateSetting: <K extends keyof ScannerSettings>(key: K, value: ScannerSettings[K]) => void;
  setRenderMode: (mode: ScannerRenderMode) => void;
  requestCapture: () => void;
  requestUnlock: () => void;
  acceptDisclosure: () => void;
  resetSettings: () => void;
};

const ScannerContext = React.createContext<ScannerContextValue | null>(null);

export function ScannerProvider({ children }: React.PropsWithChildren) {
  const [settings, setSettings] = React.useState(DEFAULT_SCANNER_SETTINGS);
  const [captureNonce, setCaptureNonce] = React.useState(0);
  const [unlockNonce, setUnlockNonce] = React.useState(0);
  const [disclosureAccepted, setDisclosureAccepted] = React.useState(false);

  const updateSetting = React.useCallback(
    <K extends keyof ScannerSettings>(key: K, value: ScannerSettings[K]) => {
      setSettings((current) => ({ ...current, [key]: value }));
    },
    []
  );

  const value = React.useMemo<ScannerContextValue>(
    () => ({
      settings,
      captureNonce,
      unlockNonce,
      disclosureAccepted,
      updateSetting,
      setRenderMode: (mode) => updateSetting('renderMode', mode),
      requestCapture: () => setCaptureNonce((value) => value + 1),
      requestUnlock: () => setUnlockNonce((value) => value + 1),
      acceptDisclosure: () => setDisclosureAccepted(true),
      resetSettings: () => setSettings(DEFAULT_SCANNER_SETTINGS),
    }),
    [captureNonce, disclosureAccepted, settings, unlockNonce, updateSetting]
  );

  return <ScannerContext value={value}>{children}</ScannerContext>;
}

export function useScanner() {
  const context = React.use(ScannerContext);
  if (!context) {
    throw new Error('useScanner must be used inside ScannerProvider');
  }
  return context;
}
