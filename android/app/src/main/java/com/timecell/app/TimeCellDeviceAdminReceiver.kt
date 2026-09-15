package com.timecell.app

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import android.widget.Toast

class TimeCellDeviceAdminReceiver : DeviceAdminReceiver() {
    companion object {
        private const val TAG = "TimeCellAdmin"
    }

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.d(TAG, "Time Cell Protection Enabled")
        Toast.makeText(context, "Time Cell Protection Enabled", Toast.LENGTH_SHORT).show()
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
        Log.d(TAG, "Time Cell Protection Disabled")
        Toast.makeText(context, "Time Cell Protection Disabled", Toast.LENGTH_SHORT).show()
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence? {
        Log.d(TAG, "Time Cell Protection disable requested")
        val hasActiveLock = SecurityHelper.hasActiveLocks(context)
        if (hasActiveLock) {
            val warning = "CRITICAL: Active app limits are enforced until 12:00 AM midnight. Time Cell Protection CANNOT be deactivated while locks are active."
            Log.w(TAG, "Rejecting Device Admin deactivation: $warning")
            Toast.makeText(context, warning, Toast.LENGTH_LONG).show()
            return warning
        }
        return null
    }
}
