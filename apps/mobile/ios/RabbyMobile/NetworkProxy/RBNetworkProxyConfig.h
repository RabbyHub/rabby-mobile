#import <Foundation/Foundation.h>

#ifndef RABBY_NETWORK_PROXY_RULES_ENABLED
#define RABBY_NETWORK_PROXY_RULES_ENABLED 0
#endif

NS_ASSUME_NONNULL_BEGIN

typedef NS_ENUM(NSInteger, RBNetworkProxyRoute) {
  RBNetworkProxyRouteDisabled = 0,
  RBNetworkProxyRouteDirect,
  RBNetworkProxyRouteProxy,
};

typedef NS_ENUM(NSInteger, RBNetworkProxyProtocol) {
  RBNetworkProxyProtocolHTTP = 0,
  RBNetworkProxyProtocolSOCKS5,
};

/**
 * Installs the SocketRocket proxy hook and the active WebSocket tracker.
 * Call once during app launch, before the first network request.
 */
FOUNDATION_EXPORT void RBNetworkProxyInstallHooks(void);

/**
 * RN's default URLSession configuration provider adds the app User-Agent. The
 * custom proxied handler must preserve the same header, so AppDelegate passes
 * the value through this shared slot.
 */
FOUNDATION_EXPORT void RBNetworkProxySetDefaultUserAgent(
    NSString *_Nullable userAgent);
FOUNDATION_EXPORT NSString *_Nullable RBNetworkProxyGetDefaultUserAgent(void);

@interface RBNetworkProxyConfigManager : NSObject

+ (instancetype)sharedManager;

@property(nonatomic, readonly, getter=isSupportedBuild) BOOL supportedBuild;
@property(nonatomic, readonly, getter=isEnabled) BOOL enabled;
@property(nonatomic, readonly) uint64_t generation;

- (void)reloadFromMMKV;

/**
 * Applies a validated JSON config immediately. When `closeWebSockets` is YES
 * and the config changed, every tracked SRWebSocket is closed.
 */
- (NSDictionary<NSString *, id> *)applyConfigJSON:(NSString *)json
                                 closeWebSockets:(BOOL)closeWebSockets
                                      closedCount:(NSInteger *_Nullable)closedCount;

- (RBNetworkProxyRoute)routeForURL:(NSURL *)url websocket:(BOOL)websocket;

- (RBNetworkProxyRoute)routeForURL:(NSURL *)url
                         websocket:(BOOL)websocket
                        sessionKey:(NSString *_Nullable *_Nullable)sessionKey
                 proxyDictionary:
                     (NSDictionary<NSString *, id> *_Nullable *_Nullable)
                         proxyDictionary
                        generation:(uint64_t *_Nullable)generation;

- (BOOL)getCurrentProxyProtocol:(RBNetworkProxyProtocol *)protocol
                           host:(NSString *_Nullable *_Nullable)host
                           port:(NSInteger *)port;

/**
 * Session identity for a route. A new config generation creates fresh
 * sessions, while old in-flight requests finish on their old sessions.
 */
- (NSString *)sessionKeyForRoute:(RBNetworkProxyRoute)route;

/**
 * `connectionProxyDictionary` for NSURLSessionConfiguration. Direct routes
 * return an explicit disable dictionary; proxy routes return the configured
 * HTTP/SOCKS proxy dictionary; disabled returns nil (system behavior).
 */
- (nullable NSDictionary<NSString *, id> *)connectionProxyDictionaryForRoute:
    (RBNetworkProxyRoute)route;

- (NSInteger)closeAllActiveWebSockets;

@end

NS_ASSUME_NONNULL_END
