package com.debank.rabbymobile;

import android.os.Looper;
import android.util.SparseArray;
import androidx.annotation.Keep;
import androidx.annotation.Nullable;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.PointerEvents;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.ref.WeakReference;

/** A standard RN container whose motion is owned by the Home UI worklet. */
@Keep
public final class HomeBottomBarMotionManager extends ReactViewManager {
  // UI thread only. A temporary detach can happen without a React unmount.
  private static final SparseArray<WeakReference<Bar>> bars = new SparseArray<>();

  private static final class Bar extends ReactViewGroup {
    final int surfaceId;
    boolean hasMotion;
    private float y;
    private float opacity;
    private boolean blocked;

    Bar(ThemedReactContext context) {
      super(context);
      surfaceId = context.getSurfaceId();
    }

    void updateMotion(double y, double opacity, boolean blocked) {
      hasMotion = true;
      this.y = (float) y;
      this.opacity = (float) opacity;
      this.blocked = blocked;
      if (isAttachedToWindow()) {
        applyMotion();
      }
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      if (hasMotion) {
        applyMotion();
      }
    }

    private void applyMotion() {
      setTranslationY(PixelUtil.toPixelFromDIP(y));
      setOpacityIfPossible(opacity);
      setPointerEvents(blocked ? PointerEvents.NONE : PointerEvents.BOX_NONE);
    }
  }

  @Override
  public String getName() {
    return "RabbyHomeBottomBarMotionSync";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new Bar(context);
  }

  // Never reuse a command-driven position for a subsequent mount.
  @Nullable
  @Override
  public ReactViewGroup prepareToRecycleView(ThemedReactContext context, ReactViewGroup view) {
    return null;
  }

  @ReactProp(name = "initialMotion")
  public void setInitialMotion(ReactViewGroup view, @Nullable ReadableArray frame) {
    // A full prop replay (e.g. on a theme change) must not rewind the bar.
    Bar bar = (Bar) view;
    if (!bar.hasMotion && frame != null && frame.size() == 3) {
      bars.put(view.getId(), new WeakReference<>(bar));
      bar.updateMotion(frame.getDouble(0), frame.getDouble(1), "none".equals(frame.getString(2)));
    }
  }

  // Compatibility path when Fabric delivers the command through its queue.
  @Override
  public void receiveCommand(ReactViewGroup view, String command, @Nullable ReadableArray args) {
    if ("rabbySetHomeBottomBarMotion".equals(command)) {
      if (args != null && args.size() == 3) {
        ((Bar) view).updateMotion(args.getDouble(0), args.getDouble(1), "none".equals(args.getString(2)));
      }
    } else {
      super.receiveCommand(view, command, args);
    }
  }

  @Override
  public void onDropViewInstance(ReactViewGroup view) {
    WeakReference<Bar> entry = bars.get(view.getId());
    if (entry != null && entry.get() == view) {
      bars.remove(view.getId());
    }
    super.onDropViewInstance(view);
  }

  // Called synchronously by the Android Fabric dispatchCommand patch.
  @Keep
  public static void setMotion(int surfaceId, int tag, double y, double opacity, boolean blocked) {
    if (Looper.myLooper() != Looper.getMainLooper()) {
      return;
    }
    WeakReference<Bar> entry = bars.get(tag);
    Bar bar = entry == null ? null : entry.get();
    if (bar != null && bar.getId() == tag && bar.surfaceId == surfaceId) {
      bar.updateMotion(y, opacity, blocked);
    }
  }
}
