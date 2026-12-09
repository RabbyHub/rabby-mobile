import React from 'react';
import { Text } from 'react-native';

export function AuditRepeatedScanProbe({ items }: { items: string[] }) {
  // REVIEW FIXTURE: three separate passes over the same input list.
  const nonEmpty = items.filter(item => item.length > 0).length;
  const totalLength = items.reduce((acc, item) => acc + item.length, 0);
  const mapped = items.map(item => item.length).filter(Boolean).length;

  return (
    <Text
      style={{
        display: 'none',
      }}>{`${nonEmpty}:${totalLength}:${mapped}`}</Text>
  );
}
