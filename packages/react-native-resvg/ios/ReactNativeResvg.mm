#import "ReactNativeResvg.h"

#import <ReactCommon/CallInvoker.h>
#import <ReactCommon/RCTTurboModule.h>

#include "ResvgJsi.h"

namespace uniffi_generated {
using namespace facebook::react;

class JSI_EXPORT NativeReactNativeResvgSpecJSI : public ObjCTurboModule {
 public:
  NativeReactNativeResvgSpecJSI(const ObjCTurboModule::InitParams& params);
  std::shared_ptr<CallInvoker> callInvoker;
};

static facebook::jsi::Value __hostFunction_ReactNativeResvg_installRustCrate(
    facebook::jsi::Runtime& rt,
    TurboModule& turboModule,
    const facebook::jsi::Value* args,
    size_t count) {
  (void)args;
  (void)count;
  auto& tm = static_cast<NativeReactNativeResvgSpecJSI&>(turboModule);
  const bool result = rabby_resvg::install(rt, tm.callInvoker);
  return facebook::jsi::Value(rt, result);
}

static facebook::jsi::Value __hostFunction_ReactNativeResvg_cleanupRustCrate(
    facebook::jsi::Runtime& rt,
    TurboModule& turboModule,
    const facebook::jsi::Value* args,
    size_t count) {
  (void)args;
  (void)count;
  (void)turboModule;
  return facebook::jsi::Value(rt, true);
}

NativeReactNativeResvgSpecJSI::NativeReactNativeResvgSpecJSI(
    const ObjCTurboModule::InitParams& params)
    : ObjCTurboModule(params), callInvoker(params.jsInvoker) {
  this->methodMap_["installRustCrate"] =
      MethodMetadata{1, __hostFunction_ReactNativeResvg_installRustCrate};
  this->methodMap_["cleanupRustCrate"] =
      MethodMetadata{1, __hostFunction_ReactNativeResvg_cleanupRustCrate};
}
}  // namespace uniffi_generated

@implementation ReactNativeResvg
RCT_EXPORT_MODULE()

#ifdef RCT_NEW_ARCH_ENABLED

- (NSNumber*)installRustCrate {
  @throw [NSException exceptionWithName:@"UnreachableException"
                                 reason:@"This method should never be called."
                               userInfo:nil];
}

- (NSNumber*)cleanupRustCrate {
  @throw [NSException exceptionWithName:@"UnreachableException"
                                 reason:@"This method should never be called."
                               userInfo:nil];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams&)params {
  return std::make_shared<uniffi_generated::NativeReactNativeResvgSpecJSI>(
      params);
}

#endif

@end
