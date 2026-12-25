#import "RBNetworkProxyURLRequestHandler.h"

#import "RBNetworkProxyConfig.h"

#if RABBY_NETWORK_PROXY_RULES_ENABLED
#import <React/RCTBridgeModule.h>
#import <React/RCTNetworking.h>

#import <mutex>

@interface RBNetworkProxyURLRequestHandler () <NSURLSessionDataDelegate>
@end

@implementation RBNetworkProxyURLRequestHandler {
  NSMapTable *_delegates;
  NSMutableDictionary<NSString *, NSURLSession *> *_sessions;
  NSMutableSet<NSURLSession *> *_retiredSessions;
  uint64_t _sessionGeneration;
  std::mutex _mutex;
  dispatch_queue_t _fallbackQueue;
}

@synthesize moduleRegistry = _moduleRegistry;

RCT_EXPORT_MODULE(RBNetworkProxyURLRequestHandler)

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (instancetype)init {
  self = [super init];
  if (self) {
    _delegates = [NSMapTable strongToStrongObjectsMapTable];
    _sessions = [NSMutableDictionary dictionary];
    _retiredSessions = [NSMutableSet set];
    _sessionGeneration = UINT64_MAX;
    _fallbackQueue =
        dispatch_queue_create("com.debank.rabbynetworkproxy.http",
                              DISPATCH_QUEUE_SERIAL);
  }
  return self;
}

- (float)handlerPriority {
  // Default RCTHTTPRequestHandler uses priority 0.
  return 100.0f;
}

- (BOOL)canHandleRequest:(NSURLRequest *)request {
  NSURL *url = request.URL;
  if (!url) return NO;
  NSString *scheme = url.scheme.lowercaseString;
  if (![scheme isEqualToString:@"http"] &&
      ![scheme isEqualToString:@"https"]) {
    return NO;
  }
  return [[RBNetworkProxyConfigManager sharedManager]
             routeForURL:url
               websocket:NO] != RBNetworkProxyRouteDisabled;
}

- (NSURLSessionConfiguration *)makeSessionConfigurationWithProxyDictionary:
    (NSDictionary<NSString *, id> *_Nullable)proxyDictionary {
  NSURLSessionConfiguration *configuration =
      [NSURLSessionConfiguration defaultSessionConfiguration];
  NSString *userAgent = RBNetworkProxyGetDefaultUserAgent();
  if (userAgent.length > 0) {
    configuration.HTTPAdditionalHeaders = @{@"User-Agent" : userAgent};
  }
  // Keep AppDelegate's User-Agent provider semantics; direct routes
  // explicitly disable any system proxy, while proxied routes inject ours.
  if (proxyDictionary) {
    configuration.connectionProxyDictionary = proxyDictionary;
  }
  return configuration;
}

- (NSOperationQueue *)makeCallbackQueue {
  NSOperationQueue *callbackQueue = [NSOperationQueue new];
  callbackQueue.maxConcurrentOperationCount = 1;

  id networking = [self.moduleRegistry moduleForName:"Networking"];
  if (networking &&
      [networking respondsToSelector:@selector(methodQueue)]) {
    dispatch_queue_t methodQueue =
        [(id<RCTBridgeModule>)networking methodQueue];
    if (methodQueue) {
      callbackQueue.underlyingQueue = methodQueue;
      return callbackQueue;
    }
  }

  callbackQueue.underlyingQueue = _fallbackQueue;
  return callbackQueue;
}

- (NSURLSessionDataTask *)sendRequest:(NSURLRequest *)request
                         withDelegate:(id<RCTURLRequestDelegate>)delegate {
  RBNetworkProxyConfigManager *manager =
      [RBNetworkProxyConfigManager sharedManager];
  NSString *sessionKey = nil;
  NSDictionary<NSString *, id> *proxyDictionary = nil;
  uint64_t generation = 0;
  RBNetworkProxyRoute route = [manager routeForURL:request.URL
                                          websocket:NO
                                         sessionKey:&sessionKey
                                  proxyDictionary:&proxyDictionary
                                       generation:&generation];
  (void)route;
  if (sessionKey.length == 0) sessionKey = @"system";

  NSArray<NSURLSession *> *sessionsToRetire = nil;
  NSURLSessionDataTask *task = nil;
  {
    std::lock_guard<std::mutex> lock(_mutex);
    if (_sessionGeneration != generation) {
      sessionsToRetire = _sessions.allValues;
      // Do not cancel active requests: they finish on the old route. New
      // requests use a fresh session keyed by the new configuration
      // generation.
      [_retiredSessions addObjectsFromArray:sessionsToRetire];
      [_sessions removeAllObjects];
      _sessionGeneration = generation;
    }

    NSURLSession *session = _sessions[sessionKey];
    if (!session) {
      NSURLSessionConfiguration *configuration =
          [self makeSessionConfigurationWithProxyDictionary:proxyDictionary];
      session = [NSURLSession
          sessionWithConfiguration:configuration
                          delegate:self
                     delegateQueue:[self makeCallbackQueue]];
      _sessions[sessionKey] = session;
    }

    task = [session dataTaskWithRequest:request];
    [_delegates setObject:delegate forKey:task];
  }

  for (NSURLSession *session in sessionsToRetire) {
    [session finishTasksAndInvalidate];
  }
  [task resume];
  return task;
}

- (void)cancelRequest:(NSURLSessionDataTask *)task {
  {
    std::lock_guard<std::mutex> lock(_mutex);
    [_delegates removeObjectForKey:task];
  }
  [task cancel];
}

- (void)invalidate {
  NSArray<NSURLSession *> *sessions = nil;
  NSArray<NSURLSession *> *retiredSessions = nil;
  {
    std::lock_guard<std::mutex> lock(_mutex);
    sessions = _sessions.allValues;
    retiredSessions = _retiredSessions.allObjects;
    [_sessions removeAllObjects];
    [_retiredSessions removeAllObjects];
    [_delegates removeAllObjects];
    _sessionGeneration = UINT64_MAX;
  }
  for (NSURLSession *session in sessions) {
    [session invalidateAndCancel];
  }
  for (NSURLSession *session in retiredSessions) {
    [session invalidateAndCancel];
  }
}

#pragma mark - NSURLSession delegate

- (void)URLSession:(NSURLSession *)session
                        task:(NSURLSessionTask *)task
             didSendBodyData:(int64_t)bytesSent
              totalBytesSent:(int64_t)totalBytesSent
    totalBytesExpectedToSend:(int64_t)totalBytesExpectedToSend {
  id<RCTURLRequestDelegate> delegate;
  {
    std::lock_guard<std::mutex> lock(_mutex);
    delegate = [_delegates objectForKey:task];
  }
  [delegate URLRequest:task didSendDataWithProgress:totalBytesSent];
}

- (void)URLSession:(NSURLSession *)session
                          task:(NSURLSessionTask *)task
    willPerformHTTPRedirection:(NSHTTPURLResponse *)response
                    newRequest:(NSURLRequest *)request
             completionHandler:
                 (void (^)(NSURLRequest *_Nullable))completionHandler {
  // Reset cookies on redirects, matching RCTHTTPRequestHandler.
  NSMutableURLRequest *nextRequest = [request mutableCopy];
  NSArray<NSHTTPCookie *> *cookies =
      [[NSHTTPCookieStorage sharedHTTPCookieStorage]
          cookiesForURL:request.URL];
  nextRequest.allHTTPHeaderFields =
      [NSHTTPCookie requestHeaderFieldsWithCookies:cookies];
  completionHandler(nextRequest);
}

- (void)URLSession:(NSURLSession *)session
              dataTask:(NSURLSessionDataTask *)task
    didReceiveResponse:(NSURLResponse *)response
     completionHandler:
         (void (^)(NSURLSessionResponseDisposition))completionHandler {
  id<RCTURLRequestDelegate> delegate;
  {
    std::lock_guard<std::mutex> lock(_mutex);
    delegate = [_delegates objectForKey:task];
  }
  [delegate URLRequest:task didReceiveResponse:response];
  completionHandler(NSURLSessionResponseAllow);
}

- (void)URLSession:(NSURLSession *)session
          dataTask:(NSURLSessionDataTask *)task
    didReceiveData:(NSData *)data {
  id<RCTURLRequestDelegate> delegate;
  {
    std::lock_guard<std::mutex> lock(_mutex);
    delegate = [_delegates objectForKey:task];
  }
  [delegate URLRequest:task didReceiveData:data];
}

- (void)URLSession:(NSURLSession *)session
              task:(NSURLSessionTask *)task
    didCompleteWithError:(NSError *_Nullable)error {
  id<RCTURLRequestDelegate> delegate;
  {
    std::lock_guard<std::mutex> lock(_mutex);
    delegate = [_delegates objectForKey:task];
    [_delegates removeObjectForKey:task];
  }
  [delegate URLRequest:task didCompleteWithError:error];
}

- (void)URLSession:(NSURLSession *)session
    didBecomeInvalidWithError:(NSError *_Nullable)error {
  std::lock_guard<std::mutex> lock(_mutex);
  [_retiredSessions removeObject:session];
}

@end
#else

@implementation RBNetworkProxyURLRequestHandler

RCT_EXPORT_MODULE(RBNetworkProxyURLRequestHandler)

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (BOOL)canHandleRequest:(NSURLRequest *)request {
  (void)request;
  return NO;
}

- (id)sendRequest:(NSURLRequest *)request
     withDelegate:(id<RCTURLRequestDelegate>)delegate {
  (void)request;
  (void)delegate;
  return nil;
}

- (void)invalidate {}

@end

#endif
