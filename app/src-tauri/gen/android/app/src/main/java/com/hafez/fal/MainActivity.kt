package com.hafez.fal

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.view.WindowInsetsControllerCompat
import java.io.File

class MainActivity : TauriActivity() {
  private var appWebView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    applySystemBarAppearance(isDark = true)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val wv = appWebView
        if (wv == null) {
          finish()
          return
        }
        wv.evaluateJavascript(
          "(function(){ return typeof window.__nabaatBack === 'function' ? Boolean(window.__nabaatBack()) : false; })()"
        ) { result ->
          if (result != "true") {
            finish()
          }
        }
      }
    })
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    appWebView = webView
    webView.addJavascriptInterface(NabaatBridge(), "NabaatAndroid")
  }

  private fun applySystemBarAppearance(isDark: Boolean) {
    runOnUiThread {
      val barColor = if (isDark) Color.parseColor("#131210") else Color.parseColor("#F6F2EA")
      @Suppress("DEPRECATION")
      window.statusBarColor = barColor
      @Suppress("DEPRECATION")
      window.navigationBarColor = barColor
      val controller = WindowInsetsControllerCompat(window, window.decorView)
      // Dark background -> light icons (false); Light background -> dark icons (true)
      controller.isAppearanceLightStatusBars = !isDark
      controller.isAppearanceLightNavigationBars = !isDark
    }
  }

  inner class NabaatBridge {
    @JavascriptInterface
    fun setSystemBars(isDark: Boolean) {
      applySystemBarAppearance(isDark)
    }

    @JavascriptInterface
    fun shareImage(base64Png: String, fileName: String, title: String): Boolean {
      return try {
        val safeName = File(fileName).name.ifBlank { "nabat-story.png" }
        val cleanBase64 = base64Png.substringAfter("base64,", base64Png)
        val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)

        val sharedDir = File(cacheDir, "shared")
        if (!sharedDir.exists()) {
          sharedDir.mkdirs()
        }
        val outFile = File(sharedDir, safeName)
        outFile.writeBytes(bytes)

        val uri = FileProvider.getUriForFile(
          this@MainActivity,
          "${packageName}.fileprovider",
          outFile
        )

        val sendIntent = Intent(Intent.ACTION_SEND).apply {
          type = "image/png"
          putExtra(Intent.EXTRA_STREAM, uri)
          putExtra(Intent.EXTRA_TITLE, title)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(sendIntent, title).apply {
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        runOnUiThread {
          startActivity(chooser)
        }
        true
      } catch (_: Exception) {
        false
      }
    }
  }
}
