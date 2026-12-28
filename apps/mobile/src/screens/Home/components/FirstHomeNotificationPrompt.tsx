import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { notificationPreferences } from '@/core/notifications/preferences';
import { refreshNotificationSettings } from '@/hooks/appNotification';
import {
  hasVisibleBlockingModal,
  useVisibleBlockingModalIds,
} from '@/utils/modalGate';

export default function FirstHomeNotificationPrompt() {
  const pending = notificationPreferences(s => s.firstHomePrompt === 'pending');
  return pending ? <RequestWhenReady /> : null;
}

function RequestWhenReady() {
  const focused = useIsFocused();
  const blocked = useVisibleBlockingModalIds().length > 0;

  useEffect(() => {
    if (!focused || blocked) return;
    const request = () => {
      if (
        AppState.currentState !== 'active' ||
        hasVisibleBlockingModal() ||
        notificationPreferences.getState().firstHomePrompt !== 'pending'
      )
        return;
      notificationPreferences.setState({ firstHomePrompt: 'done' });
      void refreshNotificationSettings('firstHome');
    };
    const listener = AppState.addEventListener('change', request);
    request();
    return () => listener.remove();
  }, [focused, blocked]);

  return null;
}
