#include <fbjni/fbjni.h>
#include <jni.h>
#include <jsi/jsi.h>
#include <ReactCommon/CallInvokerHolder.h>

#include "ResvgJsi.h"

using namespace facebook;

extern "C" JNIEXPORT jboolean JNICALL
Java_com_resvg_ReactNativeResvgModule_nativeInstallRustCrate(
    JNIEnv* env,
    jclass type,
    jlong rtPtr,
    jobject callInvokerHolderJavaObj) {
  (void)env;
  (void)type;
  using JCallInvokerHolder = facebook::react::CallInvokerHolder;

  auto holderLocal = facebook::jni::make_local(callInvokerHolderJavaObj);
  auto holderRef =
      facebook::jni::static_ref_cast<JCallInvokerHolder::javaobject>(holderLocal);
  auto* holderCxx = holderRef->cthis();
  auto jsCallInvoker = holderCxx->getCallInvoker();
  auto runtime = reinterpret_cast<jsi::Runtime*>(rtPtr);
  if (runtime == nullptr) {
    return JNI_FALSE;
  }
  return rabby_resvg::install(*runtime, jsCallInvoker) ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_resvg_ReactNativeResvgModule_nativeCleanupRustCrate(
    JNIEnv* env,
    jclass type,
    jlong rtPtr) {
  (void)env;
  (void)type;
  (void)rtPtr;
  return JNI_TRUE;
}
