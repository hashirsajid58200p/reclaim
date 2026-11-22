package com.blackout.app

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import android.widget.Toast

class BlackoutDeviceAdminReceiver : DeviceAdminReceiver() {
    companion object {
        private const val TAG = "BlackoutAdmin"
    }

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.d(TAG, "Blackout protection enabled")
        Toast.makeText(context, "Blackout protection enabled", Toast.LENGTH_SHORT).show()
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
        Log.d(TAG, "Blackout protection disabled")
        Toast.makeText(context, "Blackout protection disabled", Toast.LENGTH_SHORT).show()
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence? {
        Log.d(TAG, "Blackout Protection disable requested")
        return null
    }
}
