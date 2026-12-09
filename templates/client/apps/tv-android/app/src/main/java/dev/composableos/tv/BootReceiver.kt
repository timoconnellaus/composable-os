package dev.composableos.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * Opens the app when the TV starts. Disabled in the manifest unless res/values/config.xml sets
 * start_on_boot to true (see README.md: Android 10 and later may block it).
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Log.i(MainActivity.TAG, "Boot receiver: ${intent.action}, starting the app")
        context.startActivity(
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }
}
