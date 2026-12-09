package dev.composableos.tv

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Rect
import android.graphics.drawable.ColorDrawable
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import java.io.File
import java.util.concurrent.Executors

/**
 * A full-screen WebView showing the host's desk at /screen, where the screen pairs by a code and
 * then shows what it is set to (ADR 1032). Nearly all behaviour lives in the page; this shell
 * passes the remote's keys to it, keeps the screen awake, and recovers from load failures, lost
 * networks and renderer crashes. While the page cannot be shown, the last frame it showed stays
 * on the screen instead of a blank one.
 */
class MainActivity : Activity() {

    private val handler = Handler(Looper.getMainLooper())
    private val disk = Executors.newSingleThreadExecutor()
    private lateinit var root: FrameLayout
    private lateinit var overlay: View
    private lateinit var overlayFrame: ImageView
    private lateinit var overlayMessage: TextView
    private lateinit var overlayBadge: TextView
    private var webView: WebView? = null

    private lateinit var startUrl: String
    private lateinit var origin: Uri

    private var showingError = false
    private var mainFrameFailed = false
    private var networkLost = false
    private var retryDelayMs = RETRY_INITIAL_MS
    private var stoppedAt = 0L

    private var backLongPressFired = false
    private var backHoldMs = BACK_LONG_PRESS_MS
    private val backLongPress = Runnable {
        backLongPressFired = true
        exitApp()
    }

    private val retry = Runnable { loadStartUrl() }
    private val hideOverlay = Runnable { overlay.visibility = View.GONE }
    private val capture = Runnable { captureFrame() }

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            handler.post {
                // Back after a loss, or never loaded: load the page again (it was out of date or
                // never there). Not while out of sight; onStart reloads then.
                if ((showingError || networkLost) && stoppedAt == 0L) {
                    Log.i(TAG, "Network back, reloading")
                    networkLost = false
                    retryNow()
                }
            }
        }

        override fun onLost(network: Network) {
            handler.post { networkLost = true }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.setBackgroundDrawable(ColorDrawable(BACKGROUND))
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        setStartUrl(urlFrom(intent) ?: BuildConfig.START_URL)
        // Debug only: adb cannot hold a key for a second, so tests can shorten the hold.
        if (BuildConfig.DEBUG) backHoldMs = intent.getLongExtra(EXTRA_BACK_HOLD_MS, BACK_LONG_PRESS_MS)

        root = FrameLayout(this).apply { setBackgroundColor(BACKGROUND) }
        overlay = layoutInflater.inflate(R.layout.screen_overlay, root, false)
        overlayFrame = overlay.findViewById(R.id.last_frame)
        overlayMessage = overlay.findViewById(R.id.message)
        overlayBadge = overlay.findViewById(R.id.badge)
        root.addView(overlay)
        setContentView(root)
        hideSystemUi()

        attachNewWebView()
        showOverlay(failed = false)
        loadStartUrl()

        getSystemService(ConnectivityManager::class.java)
            ?.registerDefaultNetworkCallback(networkCallback)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Opening the app again from the TV's apps row brings the running page back.
        // In debug builds a new --es url switches page.
        urlFrom(intent)?.let {
            setStartUrl(it)
            retryNow()
        }
    }

    override fun onStart() {
        super.onStart()
        webView?.onResume()
        val away = if (stoppedAt == 0L) 0L else SystemClock.elapsedRealtime() - stoppedAt
        stoppedAt = 0L
        if (showingError || networkLost || away > RELOAD_AFTER_BACKGROUND_MS) {
            Log.i(TAG, "Back in front after ${away / 1000}s, reloading")
            networkLost = false
            retryNow()
        } else if (!showingError) {
            scheduleCapture(CAPTURE_AFTER_LOAD_MS)
        }
    }

    override fun onStop() {
        stoppedAt = SystemClock.elapsedRealtime()
        handler.removeCallbacks(retry) // no retrying while out of sight; onStart retries
        handler.removeCallbacks(backLongPress)
        handler.removeCallbacks(capture)
        webView?.onPause()
        CookieManager.getInstance().flush()
        super.onStop()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        runCatching {
            getSystemService(ConnectivityManager::class.java)
                ?.unregisterNetworkCallback(networkCallback)
        }
        webView?.let { root.removeView(it); it.destroy() }
        webView = null
        disk.shutdown()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            hideSystemUi()
            webView?.requestFocus()
        }
    }

    // ---- The remote ---------------------------------------------------------------------------

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            handleBack(event)
            return true
        }
        // Everything else (the arrows, OK, play and pause, the other media keys) goes to the
        // page as DOM key events. Keep the WebView focused so nothing else can take the keys.
        webView?.let { if (!it.hasFocus()) it.requestFocus() }
        return super.dispatchKeyEvent(event)
    }

    /**
     * Back never leaves the page: a short press reaches it as Escape (sent on release), so the
     * page decides what back means, at its top level too. Holding Back for [BACK_LONG_PRESS_MS]
     * (about a second) closes the app; Home always goes to the TV's home screen.
     */
    private fun handleBack(event: KeyEvent) {
        when (event.action) {
            KeyEvent.ACTION_DOWN -> if (event.repeatCount == 0) {
                backLongPressFired = false
                handler.removeCallbacks(backLongPress)
                handler.postDelayed(backLongPress, backHoldMs)
            }
            KeyEvent.ACTION_UP -> {
                handler.removeCallbacks(backLongPress)
                val held = event.eventTime - event.downTime
                when {
                    backLongPressFired -> Unit
                    held >= backHoldMs -> exitApp()
                    !event.isCanceled -> sendKeyToPage(KeyEvent.KEYCODE_ESCAPE)
                }
                backLongPressFired = false
            }
        }
    }

    private fun sendKeyToPage(keyCode: Int) {
        val wv = webView ?: return
        if (showingError) return
        wv.requestFocus()
        val now = SystemClock.uptimeMillis()
        wv.dispatchKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
        wv.dispatchKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
    }

    private fun exitApp() {
        Log.i(TAG, "Back held: closing")
        finish()
    }

    // ---- Loading and recovery -----------------------------------------------------------------

    private fun setStartUrl(url: String) {
        startUrl = url
        origin = Uri.parse(url)
        Log.i(TAG, "Start URL: $url")
    }

    /** Debug builds accept `--es url <url>`; release builds ignore it. */
    private fun urlFrom(intent: Intent?): String? {
        if (!BuildConfig.DEBUG) return null
        val url = intent?.getStringExtra(EXTRA_URL) ?: return null
        return url.takeIf { it.startsWith("https://") || it.startsWith("http://") }
    }

    private fun loadStartUrl() {
        handler.removeCallbacks(retry)
        mainFrameFailed = false
        webView?.loadUrl(startUrl)
    }

    /** Loads the page again now, with the last frame over it until it has loaded. */
    private fun retryNow() {
        retryDelayMs = RETRY_INITIAL_MS
        if (overlay.visibility != View.VISIBLE) showOverlay(failed = false)
        loadStartUrl()
    }

    private fun onMainFrameFailed(reason: String) {
        Log.w(TAG, "Page failed to load: $reason; retrying in ${retryDelayMs}ms")
        mainFrameFailed = true
        showingError = true
        showOverlay(failed = true)
        handler.removeCallbacks(retry)
        handler.postDelayed(retry, retryDelayMs)
        retryDelayMs = (retryDelayMs * 2).coerceAtMost(RETRY_MAX_MS)
    }

    private fun onMainFrameLoaded() {
        retryDelayMs = RETRY_INITIAL_MS
        showingError = false
        // The page draws what it shows just after it loads: keep the last frame up a moment.
        handler.removeCallbacks(hideOverlay)
        handler.postDelayed(hideOverlay, OVERLAY_HIDE_DELAY_MS)
        scheduleCapture(CAPTURE_AFTER_LOAD_MS)
        webView?.requestFocus()
    }

    /**
     * Covers the page with the last frame it showed (a small "reconnecting" mark on it when the
     * page failed), or, before any frame was kept, a plain screen saying it is retrying.
     */
    private fun showOverlay(failed: Boolean) {
        handler.removeCallbacks(hideOverlay)
        val frame = lastFrameFile().takeIf { it.exists() }?.let {
            runCatching { BitmapFactory.decodeFile(it.path) }.getOrNull()
        }
        overlayFrame.setImageBitmap(frame)
        overlayFrame.visibility = if (frame != null) View.VISIBLE else View.GONE
        overlayMessage.visibility = if (frame == null && failed) View.VISIBLE else View.GONE
        overlayBadge.visibility = if (frame != null && failed) View.VISIBLE else View.GONE
        overlay.visibility = View.VISIBLE
    }

    // ---- The last frame -----------------------------------------------------------------------

    private fun lastFrameFile() = File(noBackupFilesDir, LAST_FRAME)

    private fun scheduleCapture(delayMs: Long) {
        handler.removeCallbacks(capture)
        handler.postDelayed(capture, delayMs)
    }

    /** Keeps what the page shows now, at half size, for when it cannot be shown. */
    private fun captureFrame() {
        scheduleCapture(CAPTURE_EVERY_MS)
        if (overlay.visibility == View.VISIBLE || showingError || stoppedAt != 0L) return
        val width = root.width
        val height = root.height
        if (width == 0 || height == 0) return
        val at = IntArray(2).also { root.getLocationInWindow(it) }
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val area = Rect(at[0], at[1], at[0] + width, at[1] + height)
        PixelCopy.request(window, area, bitmap, { result ->
            if (result != PixelCopy.SUCCESS) {
                bitmap.recycle()
                return@request
            }
            disk.execute { saveFrame(bitmap) }
        }, handler)
    }

    private fun saveFrame(bitmap: Bitmap) {
        val small = Bitmap.createScaledBitmap(bitmap, bitmap.width / 2, bitmap.height / 2, true)
        bitmap.recycle()
        val target = lastFrameFile()
        val partial = File(target.parentFile, "$LAST_FRAME.part")
        runCatching {
            partial.outputStream().use { small.compress(Bitmap.CompressFormat.JPEG, 85, it) }
            if (!partial.renameTo(target)) partial.delete()
        }.onFailure { Log.w(TAG, "Last frame not kept: ${it.message}") }
        small.recycle()
    }

    // ---- The page -----------------------------------------------------------------------------

    private fun isAllowed(uri: Uri): Boolean =
        uri.scheme.equals(origin.scheme, ignoreCase = true) &&
            uri.host.equals(origin.host, ignoreCase = true) &&
            portOf(uri) == portOf(origin)

    private fun portOf(uri: Uri): Int = when {
        uri.port != -1 -> uri.port
        uri.scheme.equals("https", ignoreCase = true) -> 443
        else -> 80
    }

    private fun attachNewWebView() {
        val wv = WebView(this)
        wv.setBackgroundColor(BACKGROUND)
        wv.overScrollMode = View.OVER_SCROLL_NEVER
        wv.isVerticalScrollBarEnabled = false
        wv.isHorizontalScrollBarEnabled = false
        wv.isFocusable = true
        wv.isFocusableInTouchMode = true
        wv.setLayerType(View.LAYER_TYPE_HARDWARE, null)

        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setGeolocationEnabled(false)
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
        }
        // The screen's credential is an HttpOnly cookie of the desk origin (ADR 0780).
        CookieManager.getInstance().setAcceptCookie(true)

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame || isAllowed(request.url)) return false
                Log.i(TAG, "Ignored off-origin navigation to ${request.url}")
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) onMainFrameFailed("${error.errorCode} ${error.description}")
            }

            // For HTTP errors this runs before onPageStarted, so the failure flag is cleared only
            // when the app itself starts a load (loadStartUrl).
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame && response.statusCode >= 400) {
                    onMainFrameFailed("HTTP ${response.statusCode}")
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!mainFrameFailed) onMainFrameLoaded()
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                Log.w(TAG, "WebView renderer gone (crashed=${detail.didCrash()}), recreating")
                if (view === webView) {
                    root.removeView(view)
                    view.destroy()
                    webView = null
                    attachNewWebView()
                    retryNow()
                }
                return true
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                if (BuildConfig.DEBUG) Log.d(TAG, "console: ${message.message()}")
                return true
            }

            // No grey "play" placeholder before a video's first frame.
            override fun getDefaultVideoPoster(): Bitmap =
                Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
        }

        // Below the overlay, so the overlay covers it when shown.
        root.addView(
            wv, 0,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )
        webView = wv
        wv.requestFocus()
    }

    @Suppress("DEPRECATION")
    private fun hideSystemUi() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                hide(WindowInsets.Type.systemBars())
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    companion object {
        const val TAG = "ScreenTV"
        private const val EXTRA_URL = "url"
        private const val EXTRA_BACK_HOLD_MS = "back_hold_ms"
        private const val LAST_FRAME = "last-frame.jpg"
        private val BACKGROUND = Color.rgb(0x0b, 0x0b, 0x0b)
        private const val BACK_LONG_PRESS_MS = 1000L
        private const val RETRY_INITIAL_MS = 2_000L
        private const val RETRY_MAX_MS = 30_000L
        private const val OVERLAY_HIDE_DELAY_MS = 1_500L
        private const val CAPTURE_AFTER_LOAD_MS = 10_000L
        private const val CAPTURE_EVERY_MS = 5 * 60 * 1000L
        private const val RELOAD_AFTER_BACKGROUND_MS = 15 * 60 * 1000L
    }
}
