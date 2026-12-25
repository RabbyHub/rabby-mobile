package com.debank.rabbymobile

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class RabbyNetworkProxyPackage : TurboReactPackage() {
  override fun getModule(
    name: String,
    reactContext: ReactApplicationContext,
  ): NativeModule? {
    return if (name == RabbyNetworkProxyModule.NAME) {
      RabbyNetworkProxyModule(reactContext)
    } else {
      null
    }
  }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider {
    return ReactModuleInfoProvider {
      mapOf(
        RabbyNetworkProxyModule.NAME to ReactModuleInfo(
          RabbyNetworkProxyModule.NAME,
          RabbyNetworkProxyModule.NAME,
          false,
          false,
          false,
          false,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
        ),
      )
    }
  }
}
