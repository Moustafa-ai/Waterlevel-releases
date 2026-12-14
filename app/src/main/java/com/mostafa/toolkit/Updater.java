package com.mostafa.toolkit;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** بيقرا version.json من GitHub وينزّل الـ APK الجديد ويثبّته. */
final class Updater {

    // لو اسم حسابك أو الـ repo مختلف غيّره هنا بس
    static final String BASE = "https://github.com/Moustafa-ai/Waterlevel-releases/releases/latest/download/";
    static final String APK = "Waterlevel.apk";

    private static HttpURLConnection open(String file) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + file).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) {
            int code = c.getResponseCode();
            c.disconnect();
            throw new IOException("HTTP " + code);
        }
        return c;
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[65536];
        int n;
        while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
    }

    static JSONObject latest() throws Exception {
        HttpURLConnection c = open("version.json");
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            copy(in, bytes);
            return new JSONObject(bytes.toString("UTF-8").replace("\uFEFF", ""));
        } finally {
            c.disconnect();
        }
    }

    static void install(Context context) throws IOException {
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        int id = installer.createSession(params);
        boolean committed = false;
        HttpURLConnection c = null;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            c = open(APK);
            try (InputStream in = c.getInputStream();
                 OutputStream out = session.openWrite("apk", 0, -1)) {
                copy(in, out);
                session.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                    | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent result = PendingIntent.getActivity(
                    context, id, new Intent(context, InstallActivity.class), flags);
            session.commit(result.getIntentSender());
            committed = true;
        } finally {
            if (c != null) c.disconnect();
            if (!committed) installer.abandonSession(id);
        }
    }
}
