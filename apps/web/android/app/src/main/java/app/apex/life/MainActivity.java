package app.apex.life;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins from npm are registered by `cap sync`; plugins that live in the
        // app's own code must be registered here, before the bridge starts.
        registerPlugin(ApexPermissionsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
