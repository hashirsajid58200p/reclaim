package com.blackout.app

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat

class BlockedAppActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "BlockedAppActivity"
        const val EXTRA_PACKAGE_NAME = "extra_package_name"
        const val EXTRA_HEADLINE = "extra_headline"
        const val EXTRA_META = "extra_meta"

        @Volatile
        var isVisible: Boolean = false
    }

    private data class ThemeColors(val fill: String, val onFill: String)

    private var rootLayout: LinearLayout? = null
    private var lockIconView: ImageView? = null
    private var headlineView: TextView? = null
    private var metaView: TextView? = null
    private var closeButton: Button? = null

    private fun nativeFont(bold: Boolean = false): Typeface =
        try {
            Typeface.createFromAsset(assets, "fonts/Inter-${if (bold) "SemiBold" else "Regular"}.otf")
        } catch (_: Exception) {
            Typeface.create("sans-serif", if (bold) Typeface.BOLD else Typeface.NORMAL)
        }

    private fun isNativeDark(): Boolean {
        val prefs = SecurityHelper.getAppPrefs(this)
        return when (prefs.getString("pref_appearance_mode", "system")) {
            "light" -> false
            "dark" -> true
            else -> (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        }
    }

    private fun getThemeColors(): ThemeColors {
        val prefs = SecurityHelper.getAppPrefs(this)
        return when ((prefs.getString("pref_color_theme", "coral") ?: "coral").lowercase()) {
            "ocean" -> ThemeColors("#8ED3CC", "#102D2A")
            "glacier" -> ThemeColors("#9CBFF0", "#142438")
            "mint" -> ThemeColors("#A9D8B2", "#193322")
            "apricot" -> ThemeColors("#EDB075", "#302113")
            else -> ThemeColors("#E8A08F", "#2A1714")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val density = resources.displayMetrics.density
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            val padH = (24 * density).toInt()
            val padV = (32 * density).toInt()
            setPadding(padH, padV, padH, padV)
        }
        rootLayout = root

        val centerContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val lockIcon = ImageView(this).apply {
            setImageResource(R.drawable.blackout_lock)
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            val sizePx = (20 * density).toInt()
            layoutParams = LinearLayout.LayoutParams(sizePx, sizePx).apply {
                bottomMargin = (12 * density).toInt()
            }
        }
        lockIconView = lockIcon
        centerContainer.addView(lockIcon)

        val headlineTv = TextView(this).apply {
            typeface = nativeFont(true)
            includeFontPadding = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (6 * density).toInt()
            }
        }
        headlineView = headlineTv
        centerContainer.addView(headlineTv)

        val metaTv = TextView(this).apply {
            typeface = nativeFont(false)
            includeFontPadding = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (22 * density).toInt()
            }
        }
        metaView = metaTv
        centerContainer.addView(metaTv)

        val btnMaxWidth = (280 * density).toInt()
        val availableWidth = resources.displayMetrics.widthPixels - (48 * density).toInt()
        val btnWidth = Math.min(btnMaxWidth, Math.max((160 * density).toInt(), availableWidth))
        val btnHeight = (42 * density).toInt()
        val btn = Button(this).apply {
            text = "Close"
            isAllCaps = false
            stateListAnimator = null
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            typeface = nativeFont(true)
            includeFontPadding = false
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 0)
            minHeight = btnHeight
            minimumHeight = btnHeight
            layoutParams = LinearLayout.LayoutParams(
                btnWidth,
                btnHeight
            )
            setOnClickListener {
                SecurityHelper.performHaptic(this@BlockedAppActivity, "tick")
                navigateHomeAndFinish()
            }
        }
        closeButton = btn
        centerContainer.addView(btn)

        root.addView(centerContainer)
        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                navigateHomeAndFinish()
            }
        })

        applyTheme()
        bindIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyTheme()
        bindIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        isVisible = true
    }

    override fun onPause() {
        super.onPause()
        isVisible = false
    }

    override fun onDestroy() {
        isVisible = false
        super.onDestroy()
    }

    private fun applyTheme() {
        val density = resources.displayMetrics.density
        val dark = isNativeDark()
        val bgColor = Color.parseColor(if (dark) "#000000" else "#FAF9F5")
        val primary = Color.parseColor(if (dark) "#F5F5F2" else "#1C1C1A")
        val secondary = Color.parseColor(if (dark) "#B8B8B5" else "#626260")
        val themeColors = getThemeColors()

        window.setBackgroundDrawable(ColorDrawable(bgColor))
        @Suppress("DEPRECATION")
        window.statusBarColor = bgColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = bgColor
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }

        rootLayout?.setBackgroundColor(bgColor)
        lockIconView?.setColorFilter(secondary)
        headlineView?.setTextColor(primary)
        metaView?.setTextColor(secondary)
        closeButton?.apply {
            setTextColor(Color.parseColor(themeColors.onFill))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 10f * density
                setColor(Color.parseColor(themeColors.fill))
            }
        }
    }

    private fun bindIntent(intent: Intent?) {
        val headline = intent?.getStringExtra(EXTRA_HEADLINE)?.takeIf { it.isNotBlank() } ?: "App is locked"
        val meta = intent?.getStringExtra(EXTRA_META)?.takeIf { it.isNotBlank() } ?: "Unlocks at 12:00 AM"
        headlineView?.text = headline
        metaView?.text = meta
    }

    private fun navigateHomeAndFinish() {
        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            startActivity(homeIntent)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to navigate to Home", e)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            finishAndRemoveTask()
        } else {
            finish()
        }
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
    }
}
