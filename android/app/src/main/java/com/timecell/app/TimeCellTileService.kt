package com.timecell.app

import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.Toast
import androidx.annotation.RequiresApi

@RequiresApi(Build.VERSION_CODES.N)
class TimeCellTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        updateTileState()
    }

    override fun onClick() {
        super.onClick()
        val isActive = SecurityHelper.isFocusSessionActive(this)
        if (isActive) {
            val remainingMs = SecurityHelper.getFocusSessionUntil(this) - System.currentTimeMillis()
            val remainingMins = Math.max(1, Math.round(remainingMs / 60000.0).toInt())
            Toast.makeText(this, "Focus Session is active (${remainingMins}m remaining). Strict mode: no early bypass.", Toast.LENGTH_SHORT).show()
        } else {
            SecurityHelper.startFocusSession(this, 25)
            Toast.makeText(this, "Focus Session engaged: 25 minutes. Strict discipline.", Toast.LENGTH_SHORT).show()
        }
        updateTileState()
    }

    private fun updateTileState() {
        val tile = qsTile ?: return
        val isActive = SecurityHelper.isFocusSessionActive(this)
        tile.state = if (isActive) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.label = "Focus Session"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            if (isActive) {
                val remainingMs = SecurityHelper.getFocusSessionUntil(this) - System.currentTimeMillis()
                val remainingMins = Math.max(1, Math.round(remainingMs / 60000.0).toInt())
                tile.subtitle = "${remainingMins}m left"
            } else {
                tile.subtitle = "Off"
            }
        }
        tile.updateTile()
    }
}
