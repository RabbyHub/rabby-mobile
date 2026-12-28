package com.debank.rabbymobile.authprobe

import com.debank.rabbymobile.BuildConfig
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/**
 * Fingerprint test for the standalone `fptest` build type. Any other application
 * id gets no native module, and without it JS never shows the test. The test only
 * uses temporary keys under its own aliases and a fixed dummy text.
 */
@Suppress("OVERRIDE_DEPRECATION")
class AuthProbePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    if (BuildConfig.APPLICATION_ID == FPTEST_APPLICATION_ID) {
      listOf(AuthProbeModule(reactContext))
    } else {
      emptyList()
    }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()

  private companion object {
    const val FPTEST_APPLICATION_ID = "com.debank.rabbymobile.fptest"
  }
}
