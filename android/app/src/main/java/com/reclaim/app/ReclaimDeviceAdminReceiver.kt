package com.reclaim.app

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import android.widget.Toast

class ReclaimDeviceAdminReceiver : DeviceAdminReceiver() {
    companion object {
        private const val TAG = "ReclaimAdmin"
    }

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.d(TAG, "Reclaim protection enabled")
        Toast.makeText(context, "Uninstall protection enabled", Toast.LENGTH_SHORT).show()
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
        Log.d(TAG, "Reclaim protection disabled")
        Toast.makeText(context, "Uninstall protection disabled", Toast.LENGTH_SHORT).show()
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence? {
        Log.d(TAG, "Reclaim Protection disable requested")
        return if (SecurityHelper.hasActiveLocksFast(context)) {
            "App limits are currently active until 12:00 AM."
        } else {
            null
        }
    }
}
