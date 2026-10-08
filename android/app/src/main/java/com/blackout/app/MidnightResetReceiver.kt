package com.blackout.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MidnightResetReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "MidnightResetReceiver"
        private const val KEY_LAST_RESET_DATE = "last_reset_date"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action
        Log.d(TAG, "MidnightResetReceiver triggered. Action: $action")

        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        val prefs = SecurityHelper.getAppPrefs(context)
        val lastResetDate = prefs.getString(KEY_LAST_RESET_DATE, null)

        val isBoot = action == Intent.ACTION_BOOT_COMPLETED || action == "android.intent.action.QUICKBOOT_POWERON"

        if (isBoot) {
            Log.d(TAG, "Device booted. Re-scheduling alarms without wiping same-day locks.")
            SecurityHelper.scheduleMidnightReset(context)

            // Only perform a reset on boot if the calendar date actually advanced while the device was off
            if (lastResetDate != null && lastResetDate != todayStr) {
                Log.d(TAG, "Date changed while device was powered off ($lastResetDate -> $todayStr). Executing catchup reset.")
                SecurityHelper.resetMidnightLocks(context)
                prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
                BlackoutNotificationManager.sendMidnightResetNotification(context, 0)
            } else if (lastResetDate == null) {
                prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
            }
        } else {
            // Standard midnight reset alarm
            if (lastResetDate != todayStr) {
                Log.d(TAG, "Midnight reached for date: $todayStr. Performing daily reset.")
                SecurityHelper.resetMidnightLocks(context)
                prefs.edit().putString(KEY_LAST_RESET_DATE, todayStr).apply()
                BlackoutNotificationManager.sendMidnightResetNotification(context, 0)
            } else {
                Log.d(TAG, "Midnight reset already executed for date $todayStr. Skipping duplicate reset.")
            }
            SecurityHelper.scheduleMidnightReset(context)
        }
    }
}
