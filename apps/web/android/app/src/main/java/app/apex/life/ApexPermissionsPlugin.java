package app.apex.life;

import android.Manifest;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Apex's own Capacitor plugin: lets the web app ask for Android permissions
 * that no installed plugin covers. It has no methods of its own: Capacitor's
 * base Plugin class already provides checkPermissions() and
 * requestPermissions(), driven by the aliases declared below.
 *
 * JS side: registerPlugin("ApexPermissions").requestPermissions({ permissions: ["notifications"] })
 *
 * "notifications" is Android 13+'s POST_NOTIFICATIONS. Without it, the live-run
 * tracking notification is silently hidden (see docs/Mobile-Notes.md, stage 2b).
 */
@CapacitorPlugin(
    name = "ApexPermissions",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class ApexPermissionsPlugin extends Plugin {}
