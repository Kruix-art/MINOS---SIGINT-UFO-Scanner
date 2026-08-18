import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ScannerProvider } from '@/state/scanner-context';

export default function RootLayout() {
  return (
    <ScannerProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: '#020806' },
          headerBackButtonDisplayMode: 'minimal',
          headerStyle: { backgroundColor: '#07110d' },
          headerTintColor: '#75ffac',
        }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="controls"
          options={{
            title: 'Scanner tuning',
            presentation: 'formSheet',
            sheetGrabberVisible: true,
            sheetAllowedDetents: [0.55, 0.9],
          }}
        />
        <Stack.Screen
          name="observations"
          options={{
            title: 'Observation archive',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="privacy"
          options={{
            title: 'Privacy & support',
            presentation: 'card',
          }}
        />
      </Stack>
    </ScannerProvider>
  );
}
