package com.teverde.unumbral;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new UNUmbralAndroidBridge(), "UNUmbralNative");
        }
    }

    public class UNUmbralAndroidBridge {
        // Un guardado fallido no debe dejar una entrada vacía o a medias en MediaStore.
        private void descartar(Uri uri) {
            if (uri == null) return;
            try {
                getContentResolver().delete(uri, null, null);
            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        @JavascriptInterface
        public boolean saveImage(String base64Data, String fileName) {
            return saveQrImage(base64Data, fileName);
        }

        @JavascriptInterface
        public boolean saveQrImage(String base64Data, String fileName) {
            Uri uri = null;
            try {
                if (base64Data == null || base64Data.isEmpty()) return false;
                String cleanBase64 = base64Data;
                int commaIdx = cleanBase64.indexOf(',');
                if (commaIdx >= 0) {
                    cleanBase64 = cleanBase64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                String safeName = (fileName != null && !fileName.isEmpty()) ? fileName : ("UNUmbral_QR_" + System.currentTimeMillis() + ".png");
                if (!safeName.toLowerCase().endsWith(".png")) {
                    safeName += ".png";
                }

                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/UNUmbral");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);
                }

                uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return false;

                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os == null) throw new java.io.IOException("No se pudo abrir el archivo");
                    os.write(bytes);
                    os.flush();
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    resolver.update(uri, values, null, null);
                }
                return true;
            } catch (Exception e) {
                e.printStackTrace();
                descartar(uri);
                return false;
            }
        }

        @JavascriptInterface
        public boolean saveTextFile(String content, String fileName, String mimeType) {
            Uri uri = null;
            try {
                if (content == null || content.isEmpty()) return false;
                String safeName = (fileName != null && !fileName.isEmpty()) ? fileName : ("UNUmbral_" + System.currentTimeMillis() + ".json");
                String safeMime = (mimeType != null && !mimeType.isEmpty()) ? mimeType : "application/json";

                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, safeMime);

                Uri collectionUri;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/UNUmbral");
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    collectionUri = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                } else {
                    collectionUri = MediaStore.Files.getContentUri("external");
                }

                uri = resolver.insert(collectionUri, values);
                if (uri == null) return false;

                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os == null) throw new java.io.IOException("No se pudo abrir el archivo");
                    os.write(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    os.flush();
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.clear();
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(uri, values, null, null);
                }
                return true;
            } catch (Exception e) {
                e.printStackTrace();
                descartar(uri);
                return false;
            }
        }
    }
}
