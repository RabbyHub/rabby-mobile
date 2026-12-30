package com.debank.rabbymobile;

import android.util.Log;
import android.util.SparseArray;
import android.view.View;

import androidx.annotation.Nullable;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Native-only gesture residue diagnostics (non-production builds).
 *
 * react-native-gesture-handler keeps a registry of handlers keyed by tag and a
 * viewTag -> handlers map. A gesture object shared by several GestureDetectors
 * leaves the old handler tag in that registry forever, attached to a view that
 * is no longer in the hierarchy. This probe snapshots the registry through
 * reflection and reports handlers whose view has been detached for more than
 * one sample, plus every record is logged to logcat as [RNGestureResidue].
 */
final class GestureResidueDiagnostics {
  private static final String TAG = "RNGestureResidue";
  private static final int MAX_RECORDS = 50;
  private static final int DETACHED_SAMPLE_THRESHOLD = 2;

  private static final ArrayDeque<Map<String, Object>> RECORDS = new ArrayDeque<>();
  private static final Map<Integer, Integer> DETACHED_SAMPLES = new HashMap<>();
  private static final Set<String> BASELINE_KEYS = new HashSet<>();
  private static final Set<String> REPORTED_KEYS = new HashSet<>();
  private static boolean baselineCaptured = false;
  private static int nextId = 1;
  private static boolean probeEnabled = true;

  private GestureResidueDiagnostics() {}

  static void setProbeEnabled(boolean enabled) {
    probeEnabled = enabled;
    Log.i(TAG, "probe enabled=" + enabled);
  }

  static boolean isProbeEnabled() {
    return probeEnabled;
  }

  static WritableMap getSnapshot(ReactApplicationContext reactContext) {
    WritableMap result = Arguments.createMap();
    result.putBoolean("enabled", probeEnabled);
    WritableArray residues = Arguments.createArray();

    if (probeEnabled) {
      // Registry orphan polling is not a reliable leak signal on Android:
      // handlers of inactive/detached screens legitimately have view == null.
      // Shared-Gesture guard events are recorded by the JS patch in a bounded
      // store and merged into the floating panel snapshot, so native polling
      // stays disabled here.
      synchronized (RECORDS) {
        for (Map<String, Object> record : RECORDS) {
          residues.pushMap(toWritableMap(record));
        }
      }
    }
    result.putArray("residues", residues);
    return result;
  }

  private static void collectNativeResidues(ReactApplicationContext reactContext) {
    Object module = reactContext.getNativeModule("RNGestureHandlerModule");
    if (module == null) {
      return;
    }
    try {
      Method getRegistry = module.getClass().getMethod("getRegistry");
      Object registry = getRegistry.invoke(module);
      if (registry == null) {
        return;
      }
      synchronized (registry) {
        Field handlersField = registry.getClass().getDeclaredField("handlers");
        Field attachedToField = registry.getClass().getDeclaredField("attachedTo");
        handlersField.setAccessible(true);
        attachedToField.setAccessible(true);
        SparseArray<?> handlers = (SparseArray<?>) handlersField.get(registry);
        SparseArray<?> attachedTo = (SparseArray<?>) attachedToField.get(registry);
        if (handlers == null || attachedTo == null) {
          return;
        }
        List<Integer> attachedTags = new ArrayList<>();
        for (int i = 0; i < handlers.size(); i++) {
          int handlerTag = handlers.keyAt(i);
          Object handler = handlers.valueAt(i);
          Object viewTag = attachedTo.get(handlerTag);
          if (viewTag == null) {
            DETACHED_SAMPLES.remove(handlerTag);
            continue;
          }
          View view = readHandlerView(handler);
          boolean attached = view != null
              && view.isAttachedToWindow()
              && view.getParent() != null;
          if (attached) {
            DETACHED_SAMPLES.remove(handlerTag);
            continue;
          }
          attachedTags.add(handlerTag);
          int samples = DETACHED_SAMPLES.getOrDefault(handlerTag, 0) + 1;
          DETACHED_SAMPLES.put(handlerTag, samples);
          if (samples < DETACHED_SAMPLE_THRESHOLD) {
            continue;
          }
          String key = handlerTag + ":" + ((Number) viewTag).intValue();
          if (!baselineCaptured) {
            // The first pass only records what is already idle (screens in the
            // navigation stack that are legitimately detached). Only handlers
            // that become detached after that are reported as new residues.
            BASELINE_KEYS.add(key);
            continue;
          }
          if (BASELINE_KEYS.contains(key) || !REPORTED_KEYS.add(key)) {
            continue;
          }
          List<Integer> staleTags = new ArrayList<>();
          staleTags.add(handlerTag);
          record(
              "android-orphan-handler",
              view != null ? view.getClass().getName() : "",
              ((Number) viewTag).intValue(),
              staleTags,
              -1,
              "handler=" + handler.getClass().getSimpleName()
                  + " viewAttached=" + (view != null && view.isAttachedToWindow()));
        }
        DETACHED_SAMPLES.keySet().removeIf(tag -> !attachedTags.contains(tag));
        baselineCaptured = true;
      }
    } catch (Throwable throwable) {
      Log.w(TAG, "registry probe failed: " + throwable);
    }
  }

  @Nullable
  private static View readHandlerView(Object handler) {
    Class<?> clazz = handler.getClass();
    while (clazz != null && clazz != Object.class) {
      try {
        Field viewField = clazz.getDeclaredField("view");
        viewField.setAccessible(true);
        Object value = viewField.get(handler);
        return value instanceof View ? (View) value : null;
      } catch (NoSuchFieldException ignored) {
        clazz = clazz.getSuperclass();
      } catch (Throwable throwable) {
        return null;
      }
    }
    return null;
  }

  static void record(
      String event,
      String viewClass,
      int reactTag,
      List<Integer> staleHandlerTags,
      int newHandlerTag,
      String message) {
    Map<String, Object> record = new HashMap<>();
    synchronized (RECORDS) {
      record.put("id", nextId++);
      record.put("event", event);
      record.put("viewClass", viewClass == null ? "" : viewClass);
      record.put("reactTag", reactTag);
      record.put("staleHandlerTags", staleHandlerTags);
      record.put("leakedHandlerTags", staleHandlerTags);
      record.put("newHandlerTag", newHandlerTag);
      record.put("message", message == null ? "" : message);
      record.put("at", System.currentTimeMillis());
      while (RECORDS.size() >= MAX_RECORDS) {
        RECORDS.removeFirst();
      }
      RECORDS.addLast(record);
    }
    Log.w(TAG, "id=" + record.get("id")
        + " event=" + event
        + " view=" + viewClass
        + " tag=" + reactTag
        + " stale=" + staleHandlerTags
        + " new=" + newHandlerTag
        + " " + message);
  }

  private static WritableMap toWritableMap(Map<String, Object> record) {
    WritableMap map = Arguments.createMap();
    map.putInt("id", ((Number) record.get("id")).intValue());
    map.putString("event", String.valueOf(record.get("event")));
    map.putString("viewClass", String.valueOf(record.get("viewClass")));
    map.putInt("reactTag", ((Number) record.get("reactTag")).intValue());
    map.putInt("newHandlerTag", ((Number) record.get("newHandlerTag")).intValue());
    map.putString("message", String.valueOf(record.get("message")));
    map.putDouble("at", ((Number) record.get("at")).doubleValue());
    WritableArray stale = Arguments.createArray();
    WritableArray leaked = Arguments.createArray();
    Object staleValue = record.get("staleHandlerTags");
    if (staleValue instanceof List) {
      for (Object item : (List<?>) staleValue) {
        if (item instanceof Number) {
          stale.pushInt(((Number) item).intValue());
          leaked.pushInt(((Number) item).intValue());
        }
      }
    }
    map.putArray("staleHandlerTags", stale);
    map.putArray("leakedHandlerTags", leaked);
    return map;
  }
}
