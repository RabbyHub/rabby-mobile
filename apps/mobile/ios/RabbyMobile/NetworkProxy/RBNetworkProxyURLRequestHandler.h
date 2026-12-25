#import <Foundation/Foundation.h>
#import <React/RCTInvalidating.h>
#import <React/RCTURLRequestHandler.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * Higher-priority RN HTTP handler used only when the non-production proxy
 * rules are enabled. It routes each request to a direct or proxied
 * NSURLSession and lets the default RN handler take over when disabled.
 */
@interface RBNetworkProxyURLRequestHandler : NSObject <RCTURLRequestHandler,
                                                      RCTInvalidating>
@end

NS_ASSUME_NONNULL_END
