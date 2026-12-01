import { createContext, type RefObject } from 'react';
import type { GestureType } from 'react-native-gesture-handler';

// Owned by the sheet, so cursor movement never publishes into the stock list.
// Mini charts and standalone charts keep their usual behavior outside a sheet.
export const StockChartInteractionContext = createContext<{
  enabled: boolean;
  setInspecting: (inspecting: boolean) => void;
  inspectionGestureRef?: RefObject<GestureType | undefined>;
}>({ enabled: true, setInspecting: () => undefined });
