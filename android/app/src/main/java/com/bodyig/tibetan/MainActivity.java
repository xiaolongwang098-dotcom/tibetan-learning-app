package com.bodyig.tibetan;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    private String pendingExportJson = null;
    private ActivityResultLauncher<Intent> createBackupLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        createBackupLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                String json = pendingExportJson;
                pendingExportJson = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null && json != null) {
                    Uri uri = result.getData().getData();
                    if (uri != null) {
                        try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                            if (os != null) {
                                os.write(json.getBytes(StandardCharsets.UTF_8));
                                os.flush();
                                Toast.makeText(this, "备份文件已保存", Toast.LENGTH_SHORT).show();
                                return;
                            }
                        } catch (Exception e) {
                            Toast.makeText(this, "保存失败，请改用「复制备份文本」", Toast.LENGTH_LONG).show();
                            return;
                        }
                    }
                }
            }
        );

        super.onCreate(savedInstanceState);

        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(new BodyigNative(), "BodyigNative");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = (bridge != null) ? bridge.getWebView() : null;
                if (webView == null) {
                    finish();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){ return window.__bodyigHandleBack ? Boolean(window.__bodyigHandleBack()) : false; })()",
                    value -> {
                        if (!"true".equals(value)) finish();
                    }
                );
            }
        });
    }

    private void shareBackupFallback(String filename, String jsonContent) {
        try {
            File outFile = new File(getCacheDir(), filename);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(jsonContent.getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", outFile);
            Intent share = new Intent(Intent.ACTION_SEND);
            share.setType("application/json");
            share.putExtra(Intent.EXTRA_STREAM, uri);
            share.putExtra(Intent.EXTRA_SUBJECT, filename);
            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(share, "保存或分享备份文件"));
        } catch (Exception e) {
            Toast.makeText(this, "导出失败，请改用「复制备份文本」", Toast.LENGTH_LONG).show();
        }
    }

    public class BodyigNative {
        @JavascriptInterface
        public void setQuizKeyboardVisible(boolean visible) {
            runOnUiThread(() -> {
                WebView webView = bridge != null ? bridge.getWebView() : null;
                if (webView == null || isFinishing()) return;
                var controller = WindowCompat.getInsetsController(getWindow(), webView);
                if (visible) {
                    if (!webView.hasFocus()) webView.requestFocus();
                    controller.show(WindowInsetsCompat.Type.ime());
                } else {
                    controller.hide(WindowInsetsCompat.Type.ime());
                }
            });
        }

        @JavascriptInterface
        public void setDarkAppearance(boolean dark) {
            runOnUiThread(() -> {
                int background = Color.parseColor(dark ? "#201C19" : "#FAF7F2");
                getWindow().setStatusBarColor(background);
                getWindow().setNavigationBarColor(background);
                var controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                controller.setAppearanceLightStatusBars(!dark);
                controller.setAppearanceLightNavigationBars(!dark);
            });
        }

        @JavascriptInterface
        public boolean exportBackupFile(String filename, String jsonContent) {
            runOnUiThread(() -> {
                pendingExportJson = jsonContent;
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE, filename);
                    createBackupLauncher.launch(intent);
                } catch (ActivityNotFoundException e) {
                    pendingExportJson = null;
                    shareBackupFallback(filename, jsonContent);
                }
            });
            return true;
        }
    }
}
