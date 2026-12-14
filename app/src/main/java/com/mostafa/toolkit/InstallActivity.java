package com.mostafa.toolkit;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Bundle;
import android.widget.Toast;

/** بيعرض شاشة تأكيد التثبيت بتاعت أندرويد، أو رسالة لو التثبيت فشل. */
public class InstallActivity extends Activity {
    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        int status = getIntent().getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = getIntent().getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) startActivity(confirm);
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            String why = status == PackageInstaller.STATUS_FAILURE_ABORTED
                    ? "اتلغى التحديث"
                    : "التحديث فشل: اتأكد إن النسخة الجديدة متوقعة بنفس المفتاح";
            Toast.makeText(this, why, Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
