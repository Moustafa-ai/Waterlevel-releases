package com.mostafa.toolkit;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.View;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;

/** الواجهة كلها في assets، والكلاس ده بيوصلها بالمستشعرات والكشاف. */
public class MainActivity extends Activity implements SensorEventListener {

    private WebView web;
    private SensorManager sensors;
    private Sensor gravity;
    private CameraManager camera;
    private String torchId;
    private int maxStrength = 1;
    private final float[] g = new float[3];
    private boolean hasValue;
    private long lastPush;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        sensors = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        gravity = sensors.getDefaultSensor(Sensor.TYPE_GRAVITY);
        if (gravity == null) gravity = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        findTorch();

        web = new WebView(this);
        applyTheme(getSharedPreferences("ui", MODE_PRIVATE).getBoolean("dark", true));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("file:///android_asset/index.html");
        setContentView(web);
    }

    // ألوان شرايط النظام لازم تمشي مع المظهر اللي في style.css
    @SuppressWarnings("deprecation")
    private void applyTheme(boolean dark) {
        int bg = dark ? 0xFF0E1116 : 0xFFF4F6F9;
        web.setBackgroundColor(bg);
        getWindow().setStatusBarColor(bg);
        // قبل أندرويد 8 أيقونات الشريط السفلي بتفضل بيضا، فنسيبه غامق
        if (Build.VERSION.SDK_INT >= 26) getWindow().setNavigationBarColor(bg);
        int flags = 0;
        if (!dark) {
            flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    @SuppressWarnings("deprecation")
    private long versionCode() {
        try {
            android.content.pm.PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** بيبعت حالة التحديث للواجهة. */
    private void report(String state, String version, String notes) {
        String args = JSONObject.quote(state) + "," + JSONObject.quote(version) + "," + JSONObject.quote(notes);
        runOnUiThread(() -> {
            if (!isDestroyed()) web.evaluateJavascript("window.onUpdate && onUpdate(" + args + ")", null);
        });
    }

    private void findTorch() {
        camera = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
        try {
            for (String id : camera.getCameraIdList()) {
                CameraCharacteristics c = camera.getCameraCharacteristics(id);
                if (!Boolean.TRUE.equals(c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE))) continue;
                torchId = id;
                if (Build.VERSION.SDK_INT >= 33) {
                    Integer max = c.get(CameraCharacteristics.FLASH_INFO_STRENGTH_MAXIMUM_LEVEL);
                    if (max != null) maxStrength = max;
                }
                break;
            }
        } catch (Exception ignored) {
            torchId = null;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (gravity != null) sensors.registerListener(this, gravity, SensorManager.SENSOR_DELAY_GAME);
    }

    @Override
    protected void onPause() {
        sensors.unregisterListener(this);
        web.evaluateJavascript("window.onAppPause && onAppPause()", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        setTorch(false, 0);
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        // فلتر تنعيم عشان القراءة ما تترعشش
        float a = hasValue ? 0.15f : 1f;
        for (int i = 0; i < 3; i++) g[i] += a * (e.values[i] - g[i]);
        hasValue = true;
        if (e.timestamp - lastPush < 33_000_000L) return;
        lastPush = e.timestamp;
        web.evaluateJavascript(String.format(Locale.US,
                "window.onGravity && onGravity(%.4f,%.4f,%.4f)", g[0], g[1], g[2]), null);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) { }

    private boolean setTorch(boolean on, int strength) {
        if (torchId == null) return false;
        try {
            if (on && Build.VERSION.SDK_INT >= 33 && maxStrength > 1 && strength > 0) {
                camera.turnOnTorchWithStrengthLevel(torchId, Math.min(strength, maxStrength));
            } else {
                camera.setTorchMode(torchId, on);
            }
            return true;
        } catch (Exception e) {
            return false; // الكاميرا مستخدمة من برنامج تاني
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String info() {
            DisplayMetrics m = getResources().getDisplayMetrics();
            JSONObject o = new JSONObject();
            try {
                o.put("ydpi", m.ydpi);
                o.put("density", m.density);
                o.put("version", versionName());
                o.put("hasTorch", torchId != null);
                o.put("maxStrength", maxStrength);
                o.put("gravity", gravity != null);
                o.put("accelerometer", has(Sensor.TYPE_ACCELEROMETER));
                o.put("gyroscope", has(Sensor.TYPE_GYROSCOPE));
                o.put("magnetometer", has(Sensor.TYPE_MAGNETIC_FIELD));
            } catch (JSONException ignored) { }
            return o.toString();
        }

        private boolean has(int type) {
            return sensors.getDefaultSensor(type) != null;
        }

        @JavascriptInterface
        public void theme(boolean dark) {
            SharedPreferences.Editor e = getSharedPreferences("ui", MODE_PRIVATE).edit();
            e.putBoolean("dark", dark).apply();
            runOnUiThread(() -> applyTheme(dark));
        }

        @JavascriptInterface
        public void checkUpdate() {
            new Thread(() -> {
                try {
                    JSONObject o = Updater.latest();
                    boolean newer = o.getLong("versionCode") > versionCode();
                    report(newer ? "available" : "latest",
                            o.optString("versionName"), o.optString("notes"));
                } catch (Exception e) {
                    report("error", "", "");
                }
            }).start();
        }

        @JavascriptInterface
        public void installUpdate() {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                report("permission", "", "");
                runOnUiThread(() -> startActivity(new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()))));
                return;
            }
            report("downloading", "", "");
            new Thread(() -> {
                try {
                    Updater.install(getApplicationContext());
                    report("ready", "", "");
                } catch (Exception e) {
                    report("failed", "", "");
                }
            }).start();
        }

        @JavascriptInterface
        public boolean torch(boolean on, int strength) {
            return setTorch(on, strength);
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(ms);
            }
        }
    }
}
