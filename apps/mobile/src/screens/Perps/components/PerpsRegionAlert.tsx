import React from 'react';
import { PerpsWarningAlert } from '@/screens/PerpsShared/components/PerpsWarningAlert';

export {
  PERPS_WARNING_ALERT_DEFAULT_BOTTOM_SPACING as PERPS_REGION_ALERT_DEFAULT_BOTTOM_SPACING,
  PERPS_WARNING_ALERT_HEADER_SPACING as PERPS_REGION_ALERT_HEADER_SPACING,
  PERPS_WARNING_ALERT_HORIZONTAL_MARGIN as PERPS_REGION_ALERT_HORIZONTAL_MARGIN,
} from '@/screens/PerpsShared/components/PerpsWarningAlert';
export type { PerpsWarningAlertLayout as PerpsRegionAlertLayout } from '@/screens/PerpsShared/components/PerpsWarningAlert';

export const PerpsRegionAlert: React.FC<
  Omit<React.ComponentProps<typeof PerpsWarningAlert>, 'warning'>
> = props => <PerpsWarningAlert {...props} warning="region" />;
