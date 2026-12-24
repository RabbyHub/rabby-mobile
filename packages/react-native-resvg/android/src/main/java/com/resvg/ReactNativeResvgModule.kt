package com.resvg

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.turbomodule.core.interfaces.CallInvokerHolder

@ReactModule(name = ReactNativeResvgModule.NAME)
class ReactNativeResvgModule(reactContext: ReactApplicationContext) :
  NativeReactNativeResvgSpec(reactContext) {

  override fun getName(): String = NAME

  external fun nativeInstallRustCrate(
    runtimePointer: Long,
    callInvoker: CallInvokerHolder
  ): Boolean

  external fun nativeCleanupRustCrate(runtimePointer: Long): Boolean

  override fun installRustCrate(): Boolean {
    val context = reactApplicationContext
    return nativeInstallRustCrate(
      context.javaScriptContextHolder!!.get(),
      context.jsCallInvokerHolder!!
    )
  }

  override fun cleanupRustCrate(): Boolean {
    return nativeCleanupRustCrate(
      reactApplicationContext.javaScriptContextHolder!!.get()
    )
  }

  companion object {
    const val NAME = "ReactNativeResvg"

    init {
      System.loadLibrary("react-native-resvg")
    }
  }
}
