export type TokenSelectorActivityState = {
  controlledVisible: boolean;
  sheetVisible: boolean;
};

export type TokenSelectorSheetCommand =
  | boolean
  | 'destroy'
  | 'collapse'
  | number;

export function isTokenSelectorSheetOpeningCommand(
  command: TokenSelectorSheetCommand,
) {
  return (
    command === true ||
    command === 'collapse' ||
    (typeof command === 'number' && command >= 0)
  );
}

/**
 * The sheet keeps its content mounted after a close (`enableDismissOnClose` is
 * off), so a close must blur its search input or the keyboard stays open.
 */
export function isTokenSelectorSheetClosingCommand(
  command: TokenSelectorSheetCommand,
) {
  return (
    command === false ||
    command === 'destroy' ||
    (typeof command === 'number' && command < 0)
  );
}

export function getTokenSelectorActivityState({
  controlledVisible,
  sheetVisible,
}: TokenSelectorActivityState) {
  return {
    // Keep Store publication active until both visibility sources have closed.
    activityActive: controlledVisible || sheetVisible,
    // Android back handling follows the actual sheet, not delayed React state.
    shouldHandleAndroidBack: sheetVisible,
  };
}
