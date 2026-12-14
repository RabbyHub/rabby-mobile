// Internal modules of mixpanel-react-native's JavaScript mode that
// src/utils/analytics/mixpanel.ts uses to keep queued events behind the user's
// consent. They are untyped upstream; these match the exact version pinned in
// package.json. Check them again when upgrading the SDK.

declare module 'mixpanel-react-native/javascript/mixpanel-network' {
  export type MixpanelRequest = {
    token: string;
    endpoint: string;
    data?: unknown;
    serverURL: string;
    useIPAddressForGeoLocation: boolean;
    retryCount?: number;
    headers?: Record<string, string>;
  };

  export const MixpanelNetwork: {
    sendRequest: (request: MixpanelRequest) => Promise<unknown>;
  };
}

declare module 'mixpanel-react-native/javascript/mixpanel-queue' {
  export const MixpanelQueueManager: {
    clearQueue: (token: string, type: string) => Promise<void>;
  };
}

declare module 'mixpanel-react-native/javascript/mixpanel-constants' {
  export const MixpanelType: {
    EVENTS: '/track/';
    USER: '/engage/';
    GROUPS: '/groups/';
  };
}
