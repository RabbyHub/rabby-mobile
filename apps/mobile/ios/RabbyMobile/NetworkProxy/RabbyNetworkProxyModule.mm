#import "RabbyNetworkProxyModule.h"

#import "RBNetworkProxyConfig.h"

@implementation RabbyNetworkProxy

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

RCT_EXPORT_METHOD(applyConfig
                  : (NSString *)configJson resolver
                  : (RCTPromiseResolveBlock)resolve rejecter
                  : (RCTPromiseRejectBlock)reject) {
#if RABBY_NETWORK_PROXY_RULES_ENABLED
  (void)reject;
  NSInteger closedCount = 0;
  NSDictionary<NSString *, id> *result =
      [[RBNetworkProxyConfigManager sharedManager]
          applyConfigJSON:configJson
         closeWebSockets:YES
              closedCount:&closedCount];
  resolve(result);
#else
  (void)configJson;
  (void)reject;
  resolve(@{@"applied" : @NO, @"closedWebSockets" : @0});
#endif
}

RCT_EXPORT_METHOD(reloadFromMMKV
                  : (RCTPromiseResolveBlock)resolve rejecter
                  : (RCTPromiseRejectBlock)reject) {
#if RABBY_NETWORK_PROXY_RULES_ENABLED
  (void)reject;
  RBNetworkProxyConfigManager *manager =
      [RBNetworkProxyConfigManager sharedManager];
  [manager reloadFromMMKV];
  resolve(@{
    @"applied" : @(manager.isSupportedBuild),
    @"closedWebSockets" : @0,
  });
#else
  (void)reject;
  resolve(@{@"applied" : @NO, @"closedWebSockets" : @0});
#endif
}

@end
