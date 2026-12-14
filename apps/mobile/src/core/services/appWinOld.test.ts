function loadLegacyAppWinModule() {
  jest.resetModules();

  const appWinModule = require('./appWinOld') as typeof import('./appWinOld');
  const eventModule =
    require('@/components/GlobalBottomSheetModalOld/event') as typeof import('@/components/GlobalBottomSheetModalOld/event');
  const typesModule =
    require('@/components/GlobalBottomSheetModalOld/types') as typeof import('@/components/GlobalBottomSheetModalOld/types');

  return {
    ...appWinModule,
    ...eventModule,
    ...typesModule,
  };
}

describe('legacy apisAppWinOld global bottom sheet singleton', () => {
  afterEach(() => {
    jest.resetModules();
  });

  it('reuses the active modal id by modal name by default', () => {
    const { apisAppWinOld, EVENT_NAMES, MODAL_NAMES, globalSheetModalEvents } =
      loadLegacyAppWinModule();
    const createdIds: string[] = [];
    const presentedIds: string[] = [];

    globalSheetModalEvents.on(EVENT_NAMES.CREATE, id => {
      createdIds.push(id);
    });
    globalSheetModalEvents.on(EVENT_NAMES.PRESENT, id => {
      presentedIds.push(id);
    });

    const firstId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.TIP_PRIVACY_POLICY,
    });
    const secondId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.TIP_PRIVACY_POLICY,
    });

    expect(secondId).toBe(firstId);
    expect(createdIds).toEqual([firstId]);
    expect(presentedIds).toEqual([firstId]);
  });

  it('creates a new singleton instance after the previous one is dismissed', () => {
    const { apisAppWinOld, EVENT_NAMES, MODAL_NAMES, globalSheetModalEvents } =
      loadLegacyAppWinModule();

    const firstId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.TIP_TERM_OF_USE,
    });
    globalSheetModalEvents.emit(EVENT_NAMES.DISMISS, firstId);
    const secondId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.TIP_TERM_OF_USE,
    });

    expect(secondId).not.toBe(firstId);
  });

  it('allows explicit multiple instances for the same modal name', () => {
    const { apisAppWinOld, EVENT_NAMES, MODAL_NAMES, globalSheetModalEvents } =
      loadLegacyAppWinModule();
    const createdIds: string[] = [];

    globalSheetModalEvents.on(EVENT_NAMES.CREATE, id => {
      createdIds.push(id);
    });

    const firstId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.TIP_PRIVACY_POLICY,
      allowMultipleInstances: true,
    });
    const secondId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.TIP_PRIVACY_POLICY,
      allowMultipleInstances: true,
    });

    expect(secondId).not.toBe(firstId);
    expect(createdIds).toEqual([firstId, secondId]);
  });

  it('separates approval modals by approvalComponent', () => {
    const {
      apisAppWinOld,
      APPROVAL_MODAL_NAMES,
      EVENT_NAMES,
      MODAL_NAMES,
      globalSheetModalEvents,
    } = loadLegacyAppWinModule();
    const createdIds: string[] = [];
    const presentedIds: string[] = [];

    globalSheetModalEvents.on(EVENT_NAMES.CREATE, id => {
      createdIds.push(id);
    });
    globalSheetModalEvents.on(EVENT_NAMES.PRESENT, id => {
      presentedIds.push(id);
    });

    const signTxId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.APPROVAL,
      approvalComponent: APPROVAL_MODAL_NAMES.SignTx,
    });
    const sameSignTxId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.APPROVAL,
      approvalComponent: APPROVAL_MODAL_NAMES.SignTx,
    });
    const waitingId = apisAppWinOld.createGlobalBottomSheetModalOld({
      name: MODAL_NAMES.APPROVAL,
      approvalComponent: APPROVAL_MODAL_NAMES.PrivatekeyWaiting,
    });

    expect(sameSignTxId).toBe(signTxId);
    expect(waitingId).not.toBe(signTxId);
    expect(createdIds).toEqual([signTxId, waitingId]);
    expect(presentedIds).toEqual([signTxId]);
  });
});
