import '@exodus/patch-broken-hermes-typed-arrays';
import { setJSExceptionHandler } from 'react-native-exception-handler';
import { logger } from '@/utils/logger';
import './perfs/bundle-splitter-analysis';
import './devtools/e2eBridge';
import '@/devtools/regressionScenarios/entry';
import './databases/register';
import './core/utils/devServerSettings';
import { bootstrapOnlineConfig } from './core/config/online';

void bootstrapOnlineConfig();

setJSExceptionHandler((error, isFatal) => {
  logger.error('setJSExceptionHandler::error', {
    isFatal,
    error,
  });
}, true);

// setNativeExceptionHandler(
//   exceptionString => {
//     // your exception handler code here
//     console.debug(
//       'setNativeExceptionHandler:: exceptionString',
//       exceptionString,
//     );
//   },
//   !__DEV__,
//   true,
// );

ErrorUtils.setGlobalHandler((error, isFatal) => {
  logger.error('setGlobalHandler::error', {
    isFatal,
    error,
  });

  if (isFatal) {
    // WIP: alert on release mode?
  }
});
