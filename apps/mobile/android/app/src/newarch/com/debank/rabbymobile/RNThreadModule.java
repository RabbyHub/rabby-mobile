package com.debank.rabbymobile;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.facebook.react.ReactApplication;
import com.facebook.react.ReactNativeHost;
import com.facebook.react.ReactInstanceManager;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.JSBundleLoader;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.devsupport.interfaces.DevSupportManager;
import com.facebook.react.module.annotations.ReactModule;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okio.Okio;
import okio.Sink;

import com.reactlibrary.ReactContextBuilder;
import com.reactlibrary.JSThread;
import com.reactlibrary.ThreadBaseReactPackage;

import javax.annotation.Nullable;

@ReactModule(name = RNThreadModule.NAME)
public class RNThreadModule extends NativeRNThreadSpec implements LifecycleEventListener {
  public static final String NAME = "RNThread";
  private HashMap<Integer, JSThread> threads;

  private ReactApplicationContext reactContext;

  private ReactNativeHost reactNativeHost;

  private ReactPackage additionalThreadPackages[];

  public RNThreadModule(final ReactApplicationContext reactContext, ReactPackage additionalThreadPackages[]) {
    super(reactContext);
    this.reactContext = reactContext;
    threads = new HashMap<>();

    // React Native 0.82 is New-Architecture-only (bridgeless). The legacy
    // react-native-threads worker builds an extra Paper bridge from
    // ReactNativeHost and cannot exist in bridgeless mode. The JS wrapper
    // (@/perfs/thread) treats a rejected start as "worker disabled".
    // TODO(rn082): replace with a react-native-worklets Worker Runtime.

    this.additionalThreadPackages = additionalThreadPackages;
    reactContext.addLifecycleEventListener(this);
  }

  @Override
  public String getName() {
    return NAME;
  }

  @Override
  public void addListener(String eventType) {}

  @Override
  public void removeListeners(double count) {}

  @ReactMethod
  @Override
  public void startThread(
    final String jsFileName,
    final @Nullable ReadableMap opts,
    final Promise promise
  ) {
    Log.d(NAME, "Starting web thread - " + jsFileName);
    // React Native 0.82 is New-Architecture-only (bridgeless). The legacy
    // react-native-threads worker builds an extra Paper bridge from
    // ReactNativeHost/ReactInstanceManager and cannot exist in bridgeless mode.
    // The JS wrapper (@/perfs/thread) treats a rejected start as "worker
    // disabled". TODO(rn082): replace with a react-native-worklets Worker Runtime.
    promise.reject(
      new UnsupportedOperationException(
        "RNThread is unavailable in the New Architecture; use the worklets worker runtime"));

  }

  @ReactMethod
  @Override
  public void stopThread(final double threadId) {
    final int nativeThreadId = (int) threadId;
    final JSThread thread = threads.get(nativeThreadId);
    if (thread == null) {
      Log.d(NAME, "Cannot stop thread - thread is null for id " + nativeThreadId);
      return;
    }

    new Handler(Looper.getMainLooper()).post(new Runnable() {
      @Override
      public void run() {
        thread.terminate();
        threads.remove(nativeThreadId);
      }
    });
  }

  @ReactMethod
  @Override
  public void postThreadMessage(double threadId, String message) {
    final int nativeThreadId = (int) threadId;
    JSThread thread = threads.get(nativeThreadId);
    if (thread == null) {
      Log.d(NAME, "Cannot post message to thread - thread is null for id " + nativeThreadId);
      return;
    }

    thread.postMessage(message);
  }

  @Override
  public void onHostResume() {
    new Handler(Looper.getMainLooper()).post(new Runnable() {
      @Override
      public void run() {
        for (int threadId : threads.keySet()) {
          threads.get(threadId).onHostResume();
        }
      }
    });
  }

  @Override
  public void onHostPause() {
    new Handler(Looper.getMainLooper()).post(new Runnable() {
      @Override
      public void run() {
        for (int threadId : threads.keySet()) {
          threads.get(threadId).onHostPause();
        }
      }
    });
  }

  @Override
  public void onHostDestroy() {
    Log.d(NAME, "onHostDestroy - Clean JS Threads");

    new Handler(Looper.getMainLooper()).post(new Runnable() {
      @Override
      public void run() {
        for (int threadId : threads.keySet()) {
          threads.get(threadId).terminate();
        }
      }
    });
  }

  @Override
  public void onCatalystInstanceDestroy() {
    super.onCatalystInstanceDestroy();
    onHostDestroy();
  }

    /*
     *  Helper methods
     */

  private JSBundleLoader createDevBundleLoader(String jsFileName, String jsFileSlug) {
    String bundleUrl = bundleUrlForFile(jsFileName);
    // nested file directory will not exist in the files dir during development,
    // so remove any leading directory paths to simply download a flat file into
    // the root of the files directory.
    String[] splitFileSlug = jsFileSlug.split("/");
    String bundleOut = getReactApplicationContext().getFilesDir().getAbsolutePath() + "/" + splitFileSlug[splitFileSlug.length - 1];

    Log.d(NAME, "createDevBundleLoader - download web thread to - " + bundleOut);
    downloadScriptToFileSync(bundleUrl, bundleOut);

    return JSBundleLoader.createCachedBundleFromNetworkLoader(bundleUrl, bundleOut);
  }

  private JSBundleLoader createDevPackedBundleLoader(String jsFileName, String jsFileSlug) {
    String[] splitFileSlug = jsFileSlug.split("/");
    String basename = splitFileSlug[splitFileSlug.length - 1];
    Boolean devSupportEnabled = getDevSupportManager().getDevSupportEnabled();

    if (!devSupportEnabled) return createReleaseBundleLoader(jsFileName, jsFileSlug);

//    String fileUrl = "/data/data/" + reactContext.getPackageName() + "/files/" + basename;
    String fileUrl = reactContext.getFilesDir().getAbsolutePath() + "/" + basename;
    return JSBundleLoader.createFileLoader(fileUrl);
  }

  private JSBundleLoader createReleaseBundleLoader(String jsFileName, String jsFileSlug) {
    String[] splitFileSlug = jsFileSlug.split("/");
    String basename = splitFileSlug[splitFileSlug.length - 1];

    String assetUrl = "assets://threads/" + basename + ".bundle";
    Log.d(NAME, "createReleaseBundleLoader - reading file from assets " + assetUrl);

    return JSBundleLoader.createAssetLoader(reactContext, assetUrl, false);
  }

  private ReactInstanceManager getReactInstanceManager() {
    return reactNativeHost.getReactInstanceManager();
  }

  private DevSupportManager getDevSupportManager() {
    return getReactInstanceManager().getDevSupportManager();
  }

  private String bundleUrlForFile(final String fileName) {
    // The worker has no UI surface. A dev bundle initializes LogBox and other
    // UI-only developer modules that are intentionally absent from its runtime.
    String sourceUrl = getDevSupportManager().getSourceUrl().replace("http://", "");
    return  "http://"
            + sourceUrl.split("/")[0]
            + "/"
            + fileName
            + ".bundle?platform=android&dev=false&hot=false&minify=false";
  }

  private void downloadScriptToFileSync(String bundleUrl, String bundleOut) {
    OkHttpClient client = new OkHttpClient();
    final File out = new File(bundleOut);

    Request request = new Request.Builder()
            .url(bundleUrl)
            .build();

    try {
      Response response = client.newCall(request).execute();
      if (!response.isSuccessful()) {
        throw new RuntimeException("Error downloading thread script - " + response.toString());
      }

      Sink output = Okio.sink(out);
      Okio.buffer(response.body().source()).readAll(output);
    } catch (IOException e) {
      throw new RuntimeException("Exception downloading thread script to file", e);
    }
  }
}
