package com.debank.rabbymobile;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;

import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Produces small JPEG previews for in-app browser screenshots.
 *
 * The caller posts work to {@link #executor()} so bitmap decoding, scaling and
 * JPEG encoding never run on the UI or JS thread.
 */
public final class ImageThumbnailer {
  private static final ExecutorService EXECUTOR = Executors.newFixedThreadPool(2);

  private ImageThumbnailer() {}

  public static ExecutorService executor() {
    return EXECUTOR;
  }

  public static String createThumbnail(
      String sourceUri,
      String outputPath,
      int maxWidth,
      int maxHeight,
      float quality,
      String mode
  ) throws Exception {
    File output = new File(toFilePath(outputPath));
    if (output.isFile() && output.length() > 0) {
      return Uri.fromFile(output).toString();
    }

    File source = new File(toFilePath(sourceUri));
    if (!source.isFile()) {
      throw new IllegalArgumentException("Source image not found: " + sourceUri);
    }

    int widthLimit = Math.max(1, maxWidth);
    int heightLimit = Math.max(1, maxHeight);
    boolean cover = "cover".equalsIgnoreCase(mode);

    BitmapFactory.Options bounds = new BitmapFactory.Options();
    bounds.inJustDecodeBounds = true;
    BitmapFactory.decodeFile(source.getAbsolutePath(), bounds);
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
      throw new IllegalArgumentException("Invalid image: " + sourceUri);
    }

    float widthScale = widthLimit / (float) bounds.outWidth;
    float heightScale = heightLimit / (float) bounds.outHeight;
    float scale = Math.min(
        1f,
        cover
            ? Math.max(widthScale, heightScale)
            : Math.min(widthScale, heightScale)
    );
    int scaledWidth = Math.max(1, Math.round(bounds.outWidth * scale));
    int scaledHeight = Math.max(1, Math.round(bounds.outHeight * scale));
    int outputWidth = cover ? Math.min(scaledWidth, widthLimit) : scaledWidth;
    int outputHeight = cover ? Math.min(scaledHeight, heightLimit) : scaledHeight;

    int inSampleSize = 1;
    while (
        bounds.outWidth / (inSampleSize * 2) >= scaledWidth &&
        bounds.outHeight / (inSampleSize * 2) >= scaledHeight
    ) {
      inSampleSize *= 2;
    }

    BitmapFactory.Options decodeOptions = new BitmapFactory.Options();
    decodeOptions.inSampleSize = inSampleSize;
    Bitmap decoded = BitmapFactory.decodeFile(source.getAbsolutePath(), decodeOptions);
    if (decoded == null) {
      throw new IllegalArgumentException("Unable to decode image: " + sourceUri);
    }

    Bitmap scaledBitmap = decoded;
    if (decoded.getWidth() != scaledWidth || decoded.getHeight() != scaledHeight) {
      scaledBitmap = Bitmap.createScaledBitmap(
          decoded,
          scaledWidth,
          scaledHeight,
          true
      );
      if (scaledBitmap != decoded) {
        decoded.recycle();
      }
    }

    Bitmap outputBitmap = scaledBitmap;
    if (cover && (scaledWidth != outputWidth || scaledHeight != outputHeight)) {
      int cropX = (scaledWidth - outputWidth) / 2;
      int cropY = (scaledHeight - outputHeight) / 2;
      outputBitmap = Bitmap.createBitmap(
          scaledBitmap,
          cropX,
          cropY,
          outputWidth,
          outputHeight
      );
      if (outputBitmap != scaledBitmap) {
        scaledBitmap.recycle();
      }
    }

    File parent = output.getParentFile();
    if (parent != null && !parent.exists() && !parent.mkdirs()) {
      outputBitmap.recycle();
      throw new IllegalStateException("Unable to create image directory");
    }

    int jpegQuality = Math.max(1, Math.min(100, Math.round(quality * 100f)));
    try (FileOutputStream stream = new FileOutputStream(output)) {
      if (!outputBitmap.compress(Bitmap.CompressFormat.JPEG, jpegQuality, stream)) {
        throw new IllegalStateException("Unable to encode image thumbnail");
      }
    } finally {
      outputBitmap.recycle();
    }

    return Uri.fromFile(output).toString();
  }

  private static String toFilePath(String uri) {
    if (uri == null) {
      return "";
    }
    if (uri.startsWith("file://")) {
      String path = Uri.parse(uri).getPath();
      return path == null ? uri.substring("file://".length()) : path;
    }
    return uri;
  }
}
