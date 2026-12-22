package com.voomcut.editor;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VoomcutMediaLibraryPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
