# Keep Tauri / Android WebView JavaScriptInterface bridge intact under R8
-keepattributes JavascriptInterface
-keepclassmembers class com.hafez.fal.MainActivity$NabaatBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.hafez.fal.MainActivity$NabaatBridge { *; }
