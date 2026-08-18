import { NativeModule, requireNativeModule } from 'expo';

declare class MinosScannerModule extends NativeModule {}

export default requireNativeModule<MinosScannerModule>('MinosScanner');
