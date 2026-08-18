import { requireNativeView } from 'expo';
import * as React from 'react';

import { MinosScannerViewProps } from './MinosScanner.types';

const NativeView: React.ComponentType<MinosScannerViewProps> = requireNativeView('MinosScanner');

export default function MinosScannerView(props: MinosScannerViewProps) {
  return <NativeView {...props} />;
}
