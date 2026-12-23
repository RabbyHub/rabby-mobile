package com.debank.rabbymobile;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.module.annotations.ReactModule;

@ReactModule(name = RabbyNetworkProxyModule.NAME)
public class RabbyNetworkProxyModule extends NativeRabbyNetworkProxySpec {
  public static final String NAME = "RabbyNetworkProxy";

  public RabbyNetworkProxyModule(ReactApplicationContext reactContext) {
    super(reactContext);
    NetworkProxyManager.INSTANCE.attachReactContext(reactContext);
  }

  @Override
  @NonNull
  public String getName() {
    return NAME;
  }

  @ReactMethod
  @Override
  public void applyConfig(String configJson, Promise promise) {
    NetworkProxyApplyResult result =
        NetworkProxyManager.INSTANCE.applyConfigJsonFromJs(configJson);
    promise.resolve(toWritableMap(result));
  }

  @ReactMethod
  @Override
  public void reloadFromMMKV(Promise promise) {
    NetworkProxyApplyResult result =
        NetworkProxyManager.INSTANCE.reloadFromMMKV();
    promise.resolve(toWritableMap(result));
  }

  private WritableMap toWritableMap(NetworkProxyApplyResult result) {
    WritableMap map = Arguments.createMap();
    map.putBoolean("applied", result.getApplied());
    map.putInt("closedWebSockets", result.getClosedWebSockets());
    return map;
  }
}
