package com.debank.rabbymobile;

import android.content.Context;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewOutcomeReceiver;
import androidx.webkit.WebViewStartUpConfig;
import androidx.webkit.WebViewStartUpResult;
import androidx.webkit.WebViewStartupException;
import java.util.concurrent.ForkJoinPool;

/** Warm the provider in the launcher process without waiting for it to become ready. */
final class WebViewWarmup {
  private WebViewWarmup() {}

  // Accessed only by MainActivity on the main thread, including on recreation.
  private static boolean requested;

  static void startOnce(Context applicationContext) {
    if (requested) {
      return;
    }
    requested = true;
    try {
      WebViewStartUpConfig config = new WebViewStartUpConfig.Builder(
          task -> ForkJoinPool.commonPool().execute(() -> {
            try {
              task.run();
            } catch (RuntimeException | LinkageError unavailable) {
              // Provider discovery can fail before AndroidX installs its callback.
              RabbyStartupTrace.instant("WebViewWarmup.unavailable");
            }
          })).build();
      WebViewCompat.startUpWebView(applicationContext, config,
          new WebViewOutcomeReceiver<WebViewStartUpResult, WebViewStartupException>() {
            @Override
            public void onResult(WebViewStartUpResult result) {
              RabbyStartupTrace.instant("WebViewWarmup.ready");
            }

            @Override
            public void onError(WebViewStartupException error) {
              RabbyStartupTrace.instant("WebViewWarmup.failed");
            }
          });
    } catch (RuntimeException | LinkageError unavailable) {
      // Best effort only. The real WebView and its injection self-check run as usual.
      RabbyStartupTrace.instant("WebViewWarmup.unavailable");
    }
  }
}
