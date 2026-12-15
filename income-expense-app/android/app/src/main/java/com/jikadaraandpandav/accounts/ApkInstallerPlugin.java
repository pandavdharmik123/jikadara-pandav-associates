package com.jikadaraandpandav.accounts;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

  private final ExecutorService executor = Executors.newSingleThreadExecutor();

  private boolean hasInstallPermission() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      return getContext().getPackageManager().canRequestPackageInstalls();
    }
    return true;
  }

  @PluginMethod
  public void canInstallPackages(PluginCall call) {
    JSObject ret = new JSObject();
    ret.put("allowed", hasInstallPermission());
    call.resolve(ret);
  }

  @PluginMethod
  public void openInstallPermissionSettings(PluginCall call) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent intent = new Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:" + getContext().getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
      }
      call.resolve();
    } catch (Exception ex) {
      call.reject("Unable to open install permission settings: " + ex.getMessage(), ex);
    }
  }

  @PluginMethod
  public void downloadAndInstall(PluginCall call) {
    String rawUrl = call.getString("url", "");
    if (rawUrl == null || rawUrl.trim().isEmpty()) {
      call.reject("Download URL is required");
      return;
    }

    if (!hasInstallPermission()) {
      call.reject("Install unknown apps permission is required", "PERMISSION_REQUIRED");
      return;
    }

    String rawFileName = call.getString("fileName", "jp-accounts-update.apk");
    String safeFileName = sanitizeFileName(rawFileName);
    String expectedChecksum = call.getString("checksum", "");

    executor.execute(() -> {
      File targetFile = null;
      try {
        Context context = getContext();
        File updatesDir = new File(context.getCacheDir(), "updates");
        if (!updatesDir.exists() && !updatesDir.mkdirs()) {
          throw new IllegalStateException("Could not create updates directory");
        }

        // Remove older cached APKs so device storage stays clean
        File[] existing = updatesDir.listFiles();
        if (existing != null) {
          for (File f : existing) {
            if (f.isFile() && f.getName().endsWith(".apk")) {
              // Ignore failure
              f.delete();
            }
          }
        }

        targetFile = new File(updatesDir, safeFileName);
        downloadWithRedirects(rawUrl.trim(), targetFile, expectedChecksum);

        Uri apkUri = FileProvider.getUriForFile(
          context,
          context.getPackageName() + ".fileprovider",
          targetFile
        );

        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        context.startActivity(installIntent);

        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("fileName", safeFileName);
        call.resolve(ret);
      } catch (Exception ex) {
        if (targetFile != null && targetFile.exists()) {
          targetFile.delete();
        }
        call.reject("Failed to download or launch APK installer: " + ex.getMessage(), ex);
      }
    });
  }

  private void downloadWithRedirects(String startUrl, File destination, String expectedChecksum)
    throws Exception {
    String currentUrl = startUrl;
    HttpURLConnection conn = null;

    for (int hop = 0; hop < 5; hop++) {
      URL url = new URL(currentUrl);
      conn = (HttpURLConnection) url.openConnection();
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(20_000);
      conn.setReadTimeout(60_000);
      conn.setRequestMethod("GET");

      int code = conn.getResponseCode();
      if (
        code == HttpURLConnection.HTTP_MOVED_PERM ||
        code == HttpURLConnection.HTTP_MOVED_TEMP ||
        code == HttpURLConnection.HTTP_SEE_OTHER ||
        code == 307 ||
        code == 308
      ) {
        String location = conn.getHeaderField("Location");
        conn.disconnect();
        if (location == null || location.trim().isEmpty()) {
          throw new IllegalStateException("Redirect missing Location header");
        }
        currentUrl = new URL(url, location).toString();
        continue;
      }
      break;
    }

    if (conn == null) {
      throw new IllegalStateException("No HTTP connection created");
    }

    try {
      int status = conn.getResponseCode();
      if (status < 200 || status >= 300) {
        throw new IllegalStateException("Server returned HTTP " + status);
      }

      long totalBytes = conn.getContentLengthLong();
      MessageDigest digest = MessageDigest.getInstance("SHA-256");

      try (
        InputStream in = new BufferedInputStream(conn.getInputStream());
        FileOutputStream out = new FileOutputStream(destination)
      ) {
        byte[] buffer = new byte[16 * 1024];
        long downloaded = 0;
        int lastPercent = -1;
        long lastEmitMs = 0;

        int read;
        while ((read = in.read(buffer)) != -1) {
          out.write(buffer, 0, read);
          digest.update(buffer, 0, read);
          downloaded += read;

          long now = System.currentTimeMillis();
          int percent = totalBytes > 0 ? (int) Math.min(100, (downloaded * 100L) / totalBytes) : -1;
          if (percent != lastPercent && (now - lastEmitMs >= 150 || percent == 100)) {
            lastPercent = percent;
            lastEmitMs = now;
            JSObject progress = new JSObject();
            progress.put("percent", percent);
            progress.put("downloadedBytes", downloaded);
            progress.put("totalBytes", totalBytes);
            notifyListeners("downloadProgress", progress);
          }
        }
        out.flush();
      }

      if (expectedChecksum != null && !expectedChecksum.trim().isEmpty()) {
        String actual = bytesToHex(digest.digest());
        if (!actual.equalsIgnoreCase(expectedChecksum.trim())) {
          throw new SecurityException("APK checksum verification failed");
        }
      }
    } finally {
      conn.disconnect();
    }
  }

  private static String sanitizeFileName(String raw) {
    String base = (raw == null ? "jp-accounts-update.apk" : raw).replaceAll("[^a-zA-Z0-9._-]", "_");
    if (!base.toLowerCase(Locale.ROOT).endsWith(".apk")) {
      base = base + ".apk";
    }
    return base;
  }

  private static String bytesToHex(byte[] bytes) {
    StringBuilder sb = new StringBuilder(bytes.length * 2);
    for (byte b : bytes) {
      sb.append(String.format(Locale.ROOT, "%02x", b));
    }
    return sb.toString();
  }
}
