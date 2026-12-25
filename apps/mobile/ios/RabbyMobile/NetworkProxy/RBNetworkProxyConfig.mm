#import "RBNetworkProxyConfig.h"

#if RABBY_NETWORK_PROXY_RULES_ENABLED
#import <CFNetwork/CFNetwork.h>
#import <objc/message.h>
#import <objc/runtime.h>

#include <string>
#include <string_view>

// react-native-mmkv 4 ships the MMKV core through the MMKVCore pod (Apple ABI,
// `mmkv::` namespace); read the same store through the public MMKV headers.
#import <MMKVCore/MMKV.h>

static NSString *const kRBNetworkProxyStorageKey =
    @"@RabbyNetworkProxyConfig";
static NSString *const kRBNetworkProxyMMKVID = @"mmkv.default";

static NSHashTable *sActiveWebSockets = nil;
static NSLock *sActiveWebSocketsLock = nil;

static BOOL RBIsNonProductionBuild(void) {
#if DEBUG
  return YES;
#else
  NSString *bundleID = [NSBundle mainBundle].bundleIdentifier ?: @"";
  return [bundleID hasSuffix:@"-debug"] ||
      [bundleID hasSuffix:@"-regression"];
#endif
}
#endif

static NSString *sDefaultUserAgent = nil;

void RBNetworkProxySetDefaultUserAgent(NSString *_Nullable userAgent) {
  @synchronized([RBNetworkProxyConfigManager class]) {
    sDefaultUserAgent = [userAgent copy];
  }
}

NSString *_Nullable RBNetworkProxyGetDefaultUserAgent(void) {
  @synchronized([RBNetworkProxyConfigManager class]) {
    return sDefaultUserAgent;
  }
}

#if RABBY_NETWORK_PROXY_RULES_ENABLED

static NSString *RBNormalizeHost(NSString *value) {
  NSString *host = [[value
      stringByTrimmingCharactersInSet:[NSCharacterSet
                                          whitespaceAndNewlineCharacterSet]]
      lowercaseString];
  if ([host hasSuffix:@"."]) {
    host = [host substringToIndex:host.length - 1];
  }
  return host;
}

static BOOL RBIsValidIPv4(NSString *host) {
  NSArray<NSString *> *parts = [host componentsSeparatedByString:@"."];
  if (parts.count != 4) return NO;
  for (NSString *part in parts) {
    if (part.length == 0 || part.length > 3) return NO;
    for (NSUInteger i = 0; i < part.length; i++) {
      unichar c = [part characterAtIndex:i];
      if (c < '0' || c > '9') return NO;
    }
    NSInteger value = part.integerValue;
    if (value < 0 || value > 255) return NO;
  }
  return YES;
}

static BOOL RBIsValidHostnameLabel(NSString *label) {
  if (label.length == 0 || label.length > 63) return NO;
  for (NSUInteger i = 0; i < label.length; i++) {
    unichar c = [label characterAtIndex:i];
    BOOL isLetter = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
    BOOL isDigit = c >= '0' && c <= '9';
    BOOL isHyphen = c == '-';
    if (!isLetter && !isDigit && !isHyphen) return NO;
    if (isHyphen && (i == 0 || i == label.length - 1)) return NO;
  }
  return YES;
}

static BOOL RBIsValidHost(NSString *value) {
  NSString *host = RBNormalizeHost(value);
  if (host.length == 0 || host.length > 253) return NO;
  if ([host containsString:@":"] || [host containsString:@"/"] ||
      [host containsString:@"://"] ||
      [host rangeOfCharacterFromSet:[NSCharacterSet
                                        whitespaceAndNewlineCharacterSet]]
          .location != NSNotFound) {
    return NO;
  }
  if (RBIsValidIPv4(host)) return YES;

  BOOL onlyDigitsAndDots = YES;
  for (NSUInteger i = 0; i < host.length; i++) {
    unichar c = [host characterAtIndex:i];
    if (!((c >= '0' && c <= '9') || c == '.')) {
      onlyDigitsAndDots = NO;
      break;
    }
  }
  if (onlyDigitsAndDots) return NO;

  for (NSString *label in [host componentsSeparatedByString:@"."]) {
    if (!RBIsValidHostnameLabel(label)) return NO;
  }
  return YES;
}

static BOOL RBIsValidDomainPattern(NSString *value) {
  NSString *domain = RBNormalizeHost(value);
  if (domain.length == 0) return NO;
  if ([domain hasPrefix:@"*."]) {
    NSString *suffix = [domain substringFromIndex:2];
    if (suffix.length == 0 || [suffix containsString:@"*"]) return NO;
    if ([suffix rangeOfString:@"."].location == NSNotFound ||
        RBIsValidIPv4(suffix)) {
      return NO;
    }
    return RBIsValidHost(suffix);
  }
  if ([domain containsString:@"*"]) return NO;
  return RBIsValidHost(domain);
}

static BOOL RBMatchDomain(NSString *pattern, NSString *host) {
  NSString *normalizedPattern = RBNormalizeHost(pattern);
  NSString *normalizedHost = RBNormalizeHost(host);
  if (normalizedPattern.length == 0 || normalizedHost.length == 0) {
    return NO;
  }
  if ([normalizedPattern hasPrefix:@"*."]) {
    NSString *suffix = [normalizedPattern substringFromIndex:1];
    return normalizedHost.length > suffix.length &&
        [normalizedHost hasSuffix:suffix];
  }
  return [normalizedHost isEqualToString:normalizedPattern];
}

static BOOL RBReadBool(NSDictionary *dict, NSString *key, BOOL defaultValue) {
  id value = dict[key];
  return [value isKindOfClass:[NSNumber class]] ? [value boolValue]
                                                : defaultValue;
}

static NSDictionary<NSString *, id> *RBDirectProxyDictionary(void) {
  // NSURLSessionConfiguration.connectionProxyDictionary takes the CFNetwork
  // proxy dictionary keys as strings. Several CFNetwork constants are marked
  // macOS-only in the iOS SDK even though the iOS networking stack accepts the
  // same key names, so keep them as literals to build for iOS.
  return @{
    @"HTTPEnable" : @NO,
    @"HTTPSEnable" : @NO,
    @"SOCKSEnable" : @NO,
    @"ProxyAutoConfigEnable" : @NO,
    @"ProxyAutoDiscoveryEnable" : @NO,
  };
}

static NSDictionary<NSString *, id> *RBProxyDictionary(
    RBNetworkProxyProtocol protocol,
    NSString *host,
    NSInteger port) {
  if (protocol == RBNetworkProxyProtocolSOCKS5) {
    return @{
      @"SOCKSEnable" : @YES,
      @"SOCKSProxy" : host,
      @"SOCKSPort" : @(port),
      @"HTTPEnable" : @NO,
      @"HTTPSEnable" : @NO,
      @"ProxyAutoConfigEnable" : @NO,
      @"ProxyAutoDiscoveryEnable" : @NO,
    };
  }

  return @{
    @"HTTPEnable" : @YES,
    @"HTTPProxy" : host,
    @"HTTPPort" : @(port),
    // iOS uses the HTTP proxy settings for HTTPS CONNECT tunnels as well.
    // The HTTPS keys are harmless when honored and ignored when unavailable.
    @"HTTPSEnable" : @YES,
    @"HTTPSProxy" : host,
    @"HTTPSPort" : @(port),
    @"SOCKSEnable" : @NO,
    @"ProxyAutoConfigEnable" : @NO,
    @"ProxyAutoDiscoveryEnable" : @NO,
  };
}

static NSString *_Nullable RBReadMMKVString(NSString *key) {
  @try {
    NSArray<NSString *> *paths = NSSearchPathForDirectoriesInDomains(
        NSDocumentDirectory, NSUserDomainMask, YES);
    NSString *documents = paths.firstObject;
    if (documents.length == 0) return nil;

    NSString *basePath = [documents stringByAppendingPathComponent:@"mmkv"];
    mmkv::MMKV::initializeMMKV(
        std::string(basePath.UTF8String), mmkv::MMKVLogWarning);
    mmkv::MMKV *kv = mmkv::MMKV::mmkvWithID(
        std::string(kRBNetworkProxyMMKVID.UTF8String),
        mmkv::MMKV_SINGLE_PROCESS,
        nullptr,
        nullptr);
    if (kv == nullptr) return nil;

    std::string value;
    if (!kv->getString(
            std::string_view(key.UTF8String), value)) {
      return nil;
    }
    return [NSString stringWithUTF8String:value.c_str()];
  } @catch (NSException *exception) {
    NSLog(@"[RabbyNetworkProxy] Failed to read MMKV: %@", exception);
    return nil;
  } @catch (...) {
    return nil;
  }
}

@interface RBNetworkProxyResolvedRule : NSObject
@property(nonatomic, copy) NSString *domain;
@property(nonatomic, copy) NSSet<NSString *> *linkTypes;
@property(nonatomic) BOOL useProxy;
@end

@implementation RBNetworkProxyResolvedRule

- (BOOL)isEqual:(id)object {
  if (self == object) return YES;
  if (![object isKindOfClass:[RBNetworkProxyResolvedRule class]]) return NO;
  RBNetworkProxyResolvedRule *other = object;
  return [self.domain isEqualToString:other.domain] &&
      [self.linkTypes isEqualToSet:other.linkTypes] &&
      self.useProxy == other.useProxy;
}

@end

@interface RBNetworkProxyResolvedConfig : NSObject
@property(nonatomic, readwrite, getter=isEnabled) BOOL enabled;
@property(nonatomic) BOOL defaultUseProxy;
@property(nonatomic) RBNetworkProxyProtocol protocol;
@property(nonatomic, copy) NSString *host;
@property(nonatomic) NSInteger port;
@property(nonatomic, copy) NSArray<RBNetworkProxyResolvedRule *> *rules;
@property(nonatomic, readonly) BOOL valid;
@property(nonatomic, readonly)
    NSDictionary<NSString *, id> *proxyDictionary;
@end

@implementation RBNetworkProxyResolvedConfig {
  BOOL _valid;
  NSDictionary<NSString *, id> *_proxyDictionary;
}

@synthesize valid = _valid;
@synthesize proxyDictionary = _proxyDictionary;

- (instancetype)initWithEnabled:(BOOL)enabled
                defaultUseProxy:(BOOL)defaultUseProxy
                       protocol:(RBNetworkProxyProtocol)protocol
                           host:(NSString *)host
                           port:(NSInteger)port
                          rules:(NSArray<RBNetworkProxyResolvedRule *> *)rules {
  self = [super init];
  if (self) {
    _enabled = enabled;
    _defaultUseProxy = defaultUseProxy;
    _protocol = protocol;
    _host = [host copy];
    _port = port;
    _rules = [rules copy];
    _valid = _host.length > 0 && _port >= 1 && _port <= 65535;
    _proxyDictionary = _valid ? RBProxyDictionary(protocol, _host, _port) : nil;
  }
  return self;
}

+ (instancetype)disabledConfig {
  return [[self alloc]
      initWithEnabled:NO
       defaultUseProxy:YES
              protocol:RBNetworkProxyProtocolHTTP
                  host:@"127.0.0.1"
                  port:7890
                 rules:@[]];
}

- (BOOL)isEqualToConfig:(RBNetworkProxyResolvedConfig *)other {
  if (self == other) return YES;
  if (!other) return NO;
  return self.enabled == other.enabled &&
      self.defaultUseProxy == other.defaultUseProxy &&
      self.protocol == other.protocol &&
      [self.host isEqualToString:other.host] &&
      self.port == other.port &&
      [self.rules isEqualToArray:other.rules];
}

@end

static RBNetworkProxyResolvedConfig *_Nullable RBParseConfigJSON(
    NSString *json) {
  if (json.length == 0) return nil;
  NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
  if (!data) return nil;

  id parsed = nil;
  @try {
    parsed = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  } @catch (NSException *exception) {
    return nil;
  }
  if (![parsed isKindOfClass:[NSDictionary class]]) return nil;

  NSDictionary *root = parsed;
  NSDictionary *state = [root[@"state"] isKindOfClass:[NSDictionary class]]
      ? root[@"state"]
      : root;
  if (![state isKindOfClass:[NSDictionary class]]) return nil;

  id rawProtocol = state[@"protocol"];
  if (![rawProtocol isKindOfClass:[NSString class]]) return nil;
  NSString *protocolString = [(NSString *)rawProtocol lowercaseString];
  RBNetworkProxyProtocol protocol;
  if ([protocolString isEqualToString:@"http"]) {
    protocol = RBNetworkProxyProtocolHTTP;
  } else if ([protocolString isEqualToString:@"socks5"]) {
    protocol = RBNetworkProxyProtocolSOCKS5;
  } else {
    return nil;
  }

  id rawHost = state[@"host"];
  if (![rawHost isKindOfClass:[NSString class]]) return nil;
  NSString *host = RBNormalizeHost(rawHost);
  if (!RBIsValidHost(host)) return nil;

  id rawPort = state[@"port"];
  NSInteger port = 0;
  if ([rawPort isKindOfClass:[NSNumber class]]) {
    port = [rawPort integerValue];
  } else if ([rawPort isKindOfClass:[NSString class]]) {
    NSString *portString =
        [rawPort stringByTrimmingCharactersInSet:
                      [NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (portString.length == 0) return nil;
    for (NSUInteger i = 0; i < portString.length; i++) {
      unichar c = [portString characterAtIndex:i];
      if (c < '0' || c > '9') return nil;
    }
    port = portString.integerValue;
  } else {
    return nil;
  }
  if (port < 1 || port > 65535) return nil;

  NSMutableArray<RBNetworkProxyResolvedRule *> *rules =
      [NSMutableArray array];
  id rawRules = state[@"rules"];
  if ([rawRules isKindOfClass:[NSArray class]]) {
    for (id rawRule in rawRules) {
      if (![rawRule isKindOfClass:[NSDictionary class]]) continue;
      NSDictionary *ruleDict = rawRule;

      id rawDomain = ruleDict[@"domain"];
      if (![rawDomain isKindOfClass:[NSString class]]) continue;
      NSString *domain = RBNormalizeHost(rawDomain);
      if (!RBIsValidDomainPattern(domain)) continue;

      id rawLinkTypes = ruleDict[@"linkTypes"];
      if (![rawLinkTypes isKindOfClass:[NSArray class]]) continue;
      NSMutableSet<NSString *> *linkTypes = [NSMutableSet set];
      for (id rawType in rawLinkTypes) {
        if (![rawType isKindOfClass:[NSString class]]) continue;
        NSString *type = [(NSString *)rawType lowercaseString];
        if ([@[ @"http", @"https", @"ws", @"wss" ] containsObject:type]) {
          [linkTypes addObject:type];
        }
      }
      if (linkTypes.count == 0) continue;

      RBNetworkProxyResolvedRule *rule =
          [[RBNetworkProxyResolvedRule alloc] init];
      rule.domain = domain;
      rule.linkTypes = linkTypes;
      rule.useProxy = RBReadBool(ruleDict, @"useProxy", YES);
      [rules addObject:rule];
    }
  }

  return [[RBNetworkProxyResolvedConfig alloc]
      initWithEnabled:RBReadBool(state, @"enabled", NO)
       defaultUseProxy:RBReadBool(state, @"defaultUseProxy", YES)
              protocol:protocol
                  host:host
                  port:port
                 rules:rules];
}

static id _Nullable RBGetObjectIvar(
    id object, Class cls, const char *name) {
  Ivar ivar = class_getInstanceVariable(cls, name);
  return ivar ? object_getIvar(object, ivar) : nil;
}

static void RBTrackSocketOpened(id socket) {
  if (!socket || !sActiveWebSockets || !sActiveWebSocketsLock) return;
  [sActiveWebSocketsLock lock];
  [sActiveWebSockets addObject:socket];
  [sActiveWebSocketsLock unlock];
}

static void RBTrackSocketClosed(id socket) {
  if (!socket || !sActiveWebSockets || !sActiveWebSocketsLock) return;
  [sActiveWebSocketsLock lock];
  [sActiveWebSockets removeObject:socket];
  [sActiveWebSocketsLock unlock];
}

static NSInteger RBCloseTrackedWebSockets(void) {
  if (!sActiveWebSockets || !sActiveWebSocketsLock) return 0;
  [sActiveWebSocketsLock lock];
  NSArray *sockets = sActiveWebSockets.allObjects;
  [sActiveWebSockets removeAllObjects];
  [sActiveWebSocketsLock unlock];

  NSInteger count = 0;
  SEL closeSelector = sel_registerName("close");
  for (id socket in sockets) {
    if ([socket respondsToSelector:closeSelector]) {
      ((void (*)(id, SEL))objc_msgSend)(socket, closeSelector);
      count += 1;
    }
  }
  return count;
}

static IMP sOriginalWebSocketOpen = NULL;
static IMP sOriginalWebSocketCloseWithCode = NULL;
static IMP sOriginalConfigureProxy = NULL;
static IMP sOriginalOpenConnection = NULL;

static void RBWebSocketOpen(id self, SEL _cmd) {
  RBTrackSocketOpened(self);
  ((void (*)(id, SEL))sOriginalWebSocketOpen)(self, _cmd);
}

static void RBWebSocketCloseWithCode(
    id self, SEL _cmd, NSInteger code, NSString *reason) {
  RBTrackSocketClosed(self);
  ((void (*)(id, SEL, NSInteger, NSString *))sOriginalWebSocketCloseWithCode)(
      self, _cmd, code, reason);
}

static void RBConfigureProxy(id self, SEL _cmd) {
  RBNetworkProxyConfigManager *manager =
      [RBNetworkProxyConfigManager sharedManager];
  if (!manager.isSupportedBuild || !manager.isEnabled || !sOriginalOpenConnection) {
    ((void (*)(id, SEL))sOriginalConfigureProxy)(self, _cmd);
    return;
  }

  Class proxyClass = object_getClass(self);
  NSURL *url = RBGetObjectIvar(self, proxyClass, "_url");
  if (![url isKindOfClass:[NSURL class]]) {
    ((void (*)(id, SEL))sOriginalConfigureProxy)(self, _cmd);
    return;
  }

  RBNetworkProxyRoute route = [manager routeForURL:url websocket:YES];
  if (route == RBNetworkProxyRouteDisabled) {
    ((void (*)(id, SEL))sOriginalConfigureProxy)(self, _cmd);
    return;
  }

  if (route == RBNetworkProxyRouteProxy) {
    RBNetworkProxyProtocol protocol = RBNetworkProxyProtocolHTTP;
    NSString *host = nil;
    NSInteger port = 0;
    if (![manager getCurrentProxyProtocol:&protocol
                                     host:&host
                                     port:&port] ||
        host.length == 0) {
      ((void (*)(id, SEL))sOriginalConfigureProxy)(self, _cmd);
      return;
    }
    @try {
      if (protocol == RBNetworkProxyProtocolSOCKS5) {
        [self setValue:host forKey:@"socksProxyHost"];
        [self setValue:@(port) forKey:@"socksProxyPort"];
      } else {
        [self setValue:host forKey:@"httpProxyHost"];
        [self setValue:@(port) forKey:@"httpProxyPort"];
      }
    } @catch (NSException *exception) {
      ((void (*)(id, SEL))sOriginalConfigureProxy)(self, _cmd);
      return;
    }
  }

  ((void (*)(id, SEL))sOriginalOpenConnection)(
      self, sel_registerName("_openConnection"));
}

void RBNetworkProxyInstallHooks(void) {
  if (!RBIsNonProductionBuild()) return;

  static dispatch_once_t onceToken;
  dispatch_once(&onceToken, ^{
    sActiveWebSocketsLock = [[NSLock alloc] init];
    sActiveWebSockets = [NSHashTable weakObjectsHashTable];

    Class webSocketClass = NSClassFromString(@"SRWebSocket");
    if (webSocketClass != Nil) {
      Method openMethod = class_getInstanceMethod(
          webSocketClass, sel_registerName("open"));
      if (openMethod) {
        sOriginalWebSocketOpen = method_getImplementation(openMethod);
        method_setImplementation(
            openMethod, (IMP)RBWebSocketOpen);
      }

      Method closeMethod = class_getInstanceMethod(
          webSocketClass, sel_registerName("closeWithCode:reason:"));
      if (closeMethod) {
        sOriginalWebSocketCloseWithCode =
            method_getImplementation(closeMethod);
        method_setImplementation(
            closeMethod, (IMP)RBWebSocketCloseWithCode);
      }
    }

    Class proxyConnectClass = NSClassFromString(@"SRProxyConnect");
    if (proxyConnectClass != Nil) {
      Method configureMethod = class_getInstanceMethod(
          proxyConnectClass, sel_registerName("_configureProxy"));
      if (configureMethod) {
        sOriginalConfigureProxy =
            method_getImplementation(configureMethod);
        sOriginalOpenConnection = class_getMethodImplementation(
            proxyConnectClass, sel_registerName("_openConnection"));
        method_setImplementation(
            configureMethod, (IMP)RBConfigureProxy);
      }
    }
  });
}

@implementation RBNetworkProxyConfigManager {
  BOOL _supportedBuild;
  RBNetworkProxyResolvedConfig *_configSnapshot;
  uint64_t _generation;
}

@synthesize supportedBuild = _supportedBuild;

+ (instancetype)sharedManager {
  static RBNetworkProxyConfigManager *manager = nil;
  static dispatch_once_t onceToken;
  dispatch_once(&onceToken, ^{
    manager = [[RBNetworkProxyConfigManager alloc] init];
  });
  return manager;
}

- (instancetype)init {
  self = [super init];
  if (self) {
    _supportedBuild = RBIsNonProductionBuild();
    _configSnapshot = [RBNetworkProxyResolvedConfig disabledConfig];
    _generation = 0;
  }
  return self;
}

- (BOOL)isEnabled {
  return self.supportedBuild && _configSnapshot.enabled;
}

- (uint64_t)generation {
  @synchronized(self) {
    return _generation;
  }
}

- (void)reloadFromMMKV {
  if (!self.supportedBuild) return;
  NSString *raw = RBReadMMKVString(kRBNetworkProxyStorageKey);
  RBNetworkProxyResolvedConfig *parsed =
      raw.length > 0 ? RBParseConfigJSON(raw) : nil;
  RBNetworkProxyResolvedConfig *next =
      parsed ?: [RBNetworkProxyResolvedConfig disabledConfig];
  [self applyResolvedConfig:next closeWebSockets:NO];
}

- (NSDictionary<NSString *, id> *)applyConfigJSON:(NSString *)json
                                 closeWebSockets:(BOOL)closeWebSockets
                                      closedCount:(NSInteger *)closedCount {
  if (!self.supportedBuild) {
    return @{@"applied" : @NO, @"closedWebSockets" : @0};
  }

  RBNetworkProxyResolvedConfig *parsed = RBParseConfigJSON(json);
  if (!parsed) {
    return @{@"applied" : @NO, @"closedWebSockets" : @0};
  }

  NSInteger closed =
      [self applyResolvedConfig:parsed closeWebSockets:closeWebSockets];
  if (closedCount) *closedCount = closed;
  return @{@"applied" : @YES, @"closedWebSockets" : @(closed)};
}

- (NSInteger)applyResolvedConfig:(RBNetworkProxyResolvedConfig *)config
                 closeWebSockets:(BOOL)closeWebSockets {
  BOOL changed = NO;
  @synchronized(self) {
    if (![_configSnapshot isEqualToConfig:config]) {
      _configSnapshot = config;
      _generation += 1;
      changed = YES;
    }
  }

  if (changed && closeWebSockets) {
    return RBCloseTrackedWebSockets();
  }
  return 0;
}

- (RBNetworkProxyRoute)routeForURL:(NSURL *)url websocket:(BOOL)websocket {
  return [self routeForURL:url
                  websocket:websocket
                 sessionKey:NULL
              proxyDictionary:NULL
                 generation:NULL];
}

- (RBNetworkProxyRoute)routeForURL:(NSURL *)url
                         websocket:(BOOL)websocket
                        sessionKey:(NSString *_Nullable *_Nullable)sessionKey
                 proxyDictionary:
                     (NSDictionary<NSString *, id> *_Nullable *_Nullable)
                         proxyDictionary
                        generation:(uint64_t *_Nullable)generation {
  if (!self.supportedBuild || !url) {
    if (sessionKey) *sessionKey = @"system";
    if (proxyDictionary) *proxyDictionary = nil;
    if (generation) *generation = self.generation;
    return RBNetworkProxyRouteDisabled;
  }

  RBNetworkProxyResolvedConfig *snapshot;
  uint64_t snapshotGeneration;
  @synchronized(self) {
    snapshot = _configSnapshot;
    snapshotGeneration = _generation;
  }
  if (generation) *generation = snapshotGeneration;

  if (!snapshot.enabled || !snapshot.valid) {
    if (sessionKey) *sessionKey = @"system";
    if (proxyDictionary) *proxyDictionary = nil;
    return RBNetworkProxyRouteDisabled;
  }

  NSString *scheme = url.scheme.lowercaseString;
  NSString *linkType = nil;
  if (websocket) {
    if ([scheme isEqualToString:@"ws"] || [scheme isEqualToString:@"http"]) {
      linkType = @"ws";
    } else if ([scheme isEqualToString:@"wss"] ||
               [scheme isEqualToString:@"https"]) {
      linkType = @"wss";
    }
  } else if ([scheme isEqualToString:@"http"]) {
    linkType = @"http";
  } else if ([scheme isEqualToString:@"https"]) {
    linkType = @"https";
  }

  NSString *host = RBNormalizeHost(url.host ?: @"");
  if (linkType == nil || host.length == 0) {
    if (sessionKey) *sessionKey = @"system";
    if (proxyDictionary) *proxyDictionary = nil;
    return RBNetworkProxyRouteDisabled;
  }

  RBNetworkProxyResolvedRule *matchedRule = nil;
  for (RBNetworkProxyResolvedRule *rule in snapshot.rules) {
    if ([rule.linkTypes containsObject:linkType] &&
        RBMatchDomain(rule.domain, host)) {
      matchedRule = rule;
      break;
    }
  }

  BOOL useProxy = matchedRule ? matchedRule.useProxy
                              : snapshot.defaultUseProxy;
  if (useProxy) {
    if (sessionKey) {
      *sessionKey = [NSString
          stringWithFormat:@"proxy:%ld:%@:%ld",
                           (long)snapshot.protocol,
                           snapshot.host,
                           (long)snapshot.port];
    }
    if (proxyDictionary) *proxyDictionary = snapshot.proxyDictionary;
    return RBNetworkProxyRouteProxy;
  }

  if (sessionKey) *sessionKey = @"direct";
  if (proxyDictionary) *proxyDictionary = RBDirectProxyDictionary();
  return RBNetworkProxyRouteDirect;
}

- (BOOL)getCurrentProxyProtocol:(RBNetworkProxyProtocol *)protocol
                           host:(NSString *_Nullable *_Nullable)host
                           port:(NSInteger *)port {
  RBNetworkProxyResolvedConfig *snapshot;
  @synchronized(self) {
    snapshot = _configSnapshot;
  }
  if (!snapshot.valid || !snapshot.enabled) return NO;
  if (protocol) *protocol = snapshot.protocol;
  if (host) *host = snapshot.host;
  if (port) *port = snapshot.port;
  return YES;
}

- (NSString *)sessionKeyForRoute:(RBNetworkProxyRoute)route {
  if (route == RBNetworkProxyRouteDirect) return @"direct";
  if (route != RBNetworkProxyRouteProxy) return @"system";

  RBNetworkProxyResolvedConfig *snapshot;
  @synchronized(self) {
    snapshot = _configSnapshot;
  }
  return [NSString stringWithFormat:@"proxy:%ld:%@:%ld",
                                    (long)snapshot.protocol,
                                    snapshot.host,
                                    (long)snapshot.port];
}

- (NSDictionary<NSString *, id> *)connectionProxyDictionaryForRoute:
    (RBNetworkProxyRoute)route {
  if (route == RBNetworkProxyRouteDirect) {
    return RBDirectProxyDictionary();
  }
  if (route != RBNetworkProxyRouteProxy) return nil;

  RBNetworkProxyResolvedConfig *snapshot;
  @synchronized(self) {
    snapshot = _configSnapshot;
  }
  return snapshot.proxyDictionary;
}

- (NSInteger)closeAllActiveWebSockets {
  return RBCloseTrackedWebSockets();
}

@end

#else

void RBNetworkProxyInstallHooks(void) {}

@implementation RBNetworkProxyConfigManager

+ (instancetype)sharedManager {
  static RBNetworkProxyConfigManager *manager = nil;
  static dispatch_once_t onceToken;
  dispatch_once(&onceToken, ^{
    manager = [[self alloc] init];
  });
  return manager;
}

- (BOOL)isSupportedBuild {
  return NO;
}

- (BOOL)isEnabled {
  return NO;
}

- (uint64_t)generation {
  return 0;
}

- (void)reloadFromMMKV {}

- (NSDictionary<NSString *, id> *)applyConfigJSON:(NSString *)json
                                 closeWebSockets:(BOOL)closeWebSockets
                                      closedCount:(NSInteger *_Nullable)closedCount {
  (void)json;
  (void)closeWebSockets;
  if (closedCount) {
    *closedCount = 0;
  }
  return @{@"applied" : @NO, @"closedWebSockets" : @0};
}

- (RBNetworkProxyRoute)routeForURL:(NSURL *)url websocket:(BOOL)websocket {
  (void)url;
  (void)websocket;
  return RBNetworkProxyRouteDisabled;
}

- (RBNetworkProxyRoute)routeForURL:(NSURL *)url
                         websocket:(BOOL)websocket
                        sessionKey:(NSString *_Nullable *_Nullable)sessionKey
                 proxyDictionary:
                     (NSDictionary<NSString *, id> *_Nullable *_Nullable)
                         proxyDictionary
                        generation:(uint64_t *_Nullable)generation {
  (void)url;
  (void)websocket;
  if (sessionKey) {
    *sessionKey = @"system";
  }
  if (proxyDictionary) {
    *proxyDictionary = nil;
  }
  if (generation) {
    *generation = 0;
  }
  return RBNetworkProxyRouteDisabled;
}

- (BOOL)getCurrentProxyProtocol:(RBNetworkProxyProtocol *)protocol
                           host:(NSString *_Nullable *_Nullable)host
                           port:(NSInteger *)port {
  (void)protocol;
  (void)host;
  (void)port;
  return NO;
}

- (NSString *)sessionKeyForRoute:(RBNetworkProxyRoute)route {
  (void)route;
  return @"system";
}

- (nullable NSDictionary<NSString *, id> *)connectionProxyDictionaryForRoute:
    (RBNetworkProxyRoute)route {
  (void)route;
  return nil;
}

- (NSInteger)closeAllActiveWebSockets {
  return 0;
}

@end

#endif
