package com.reclaim.app

import android.content.Context
import android.util.Log
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object ReclaimLogger {
    private const val LOG_FILE_NAME = "reclaim_diagnostics.log"
    private const val MAX_FILE_SIZE = 256 * 1024L // 256 KB
    private val dateFormat: ThreadLocal<SimpleDateFormat> = ThreadLocal.withInitial {
        SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US)
    }

    @Synchronized
    fun appendLog(context: Context?, level: String, tag: String, message: String, throwable: Throwable? = null) {
        if (context == null) return
        try {
            val file = File(context.filesDir, LOG_FILE_NAME)
            if (file.exists() && file.length() > MAX_FILE_SIZE) {
                // Trim by half
                try {
                    val content = file.readText()
                    val half = content.substring(content.length / 2)
                    file.writeText("[TRUNCATED LOG HEADER]\n$half")
                } catch (e: Exception) {
                    file.delete()
                }
            }

            val formatter = dateFormat.get() ?: SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US)
            val timestamp = formatter.format(Date())
            val sb = StringBuilder()
            sb.append(timestamp).append(" [").append(level).append("] ").append(tag).append(": ").append(message).append("\n")
            if (throwable != null) {
                sb.append(Log.getStackTraceString(throwable)).append("\n")
            }

            FileOutputStream(file, true).use { fos ->
                fos.write(sb.toString().toByteArray())
            }
        } catch (e: Exception) {
            Log.w("ReclaimLogger", "Failed to write diagnostics log", e)
        }
    }

    fun d(context: Context?, tag: String, message: String) {
        Log.d(tag, message)
        appendLog(context, "DEBUG", tag, message)
    }

    fun i(context: Context?, tag: String, message: String) {
        Log.i(tag, message)
        appendLog(context, "INFO", tag, message)
    }

    fun w(context: Context?, tag: String, message: String, throwable: Throwable? = null) {
        Log.w(tag, message, throwable)
        appendLog(context, "WARN", tag, message, throwable)
    }

    fun e(context: Context?, tag: String, message: String, throwable: Throwable? = null) {
        Log.e(tag, message, throwable)
        appendLog(context, "ERROR", tag, message, throwable)
    }

    fun getLogs(context: Context): String {
        return try {
            val file = File(context.filesDir, LOG_FILE_NAME)
            if (file.exists()) {
                file.readText()
            } else {
                // Check legacy log file if present
                val legacyFile = File(context.filesDir, "timecell_diagnostics.log")
                if (legacyFile.exists()) legacyFile.readText() else "No diagnostic logs recorded yet."
            }
        } catch (e: Exception) {
            "Error reading diagnostic logs: ${e.message}"
        }
    }

    fun clearLogs(context: Context): Boolean {
        return try {
            val file = File(context.filesDir, LOG_FILE_NAME)
            val legacyFile = File(context.filesDir, "timecell_diagnostics.log")
            if (legacyFile.exists()) legacyFile.delete()
            if (file.exists()) file.delete() else true
        } catch (e: Exception) {
            false
        }
    }
}
