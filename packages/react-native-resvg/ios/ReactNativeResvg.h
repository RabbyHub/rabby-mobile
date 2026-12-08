#pragma once

#ifdef RCT_NEW_ARCH_ENABLED
#import "ResvgSpec.h"

@interface ReactNativeResvg : NSObject <NativeReactNativeResvgSpec>
#else
#import <React/RCTBridgeModule.h>

@interface ReactNativeResvg : NSObject <RCTBridgeModule>
#endif

@end
