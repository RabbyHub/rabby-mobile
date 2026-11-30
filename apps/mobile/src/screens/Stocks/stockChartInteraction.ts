import { createContext } from 'react';

// Owned by the sheet, so cursor movement never publishes into the stock list.
// Mini charts and standalone charts keep their usual behavior outside a sheet.
export const StockChartInteractionContext = createContext<{
  enabled: boolean;
  setInspecting: (inspecting: boolean) => void;
}>({ enabled: true, setInspecting: () => undefined });
