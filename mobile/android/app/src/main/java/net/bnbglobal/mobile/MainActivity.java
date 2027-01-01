package net.bnbglobal.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private static final String[] ITEMS = {
        "Name the customer workflow you need to protect",
        "Choose who decides when to roll back",
        "Write one check that proves the workflow recovered"
    };
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(24), dp(28), dp(24), dp(24));
        scroll.addView(body, new ScrollView.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(scroll);

        heading(body, "B&B Global Services", 28);
        heading(body, "Release recovery checklist", 20);
        label(body, "Use this checklist offline. It does not send anything to B&B.", false);
        TextView progress = label(body, "0 of 3 ready", false);
        progress.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        final CheckBox[] checks = new CheckBox[ITEMS.length];
        for (int i = 0; i < ITEMS.length; i++) {
            CheckBox box = new CheckBox(this);
            box.setId(4200 + i);
            box.setText(ITEMS[i]);
            box.setTextSize(17);
            box.setMinHeight(dp(48));
            checks[i] = box;
            body.addView(box);
        }
        for (CheckBox box : checks) {
            box.setOnCheckedChangeListener((button, checked) -> {
                int count = 0;
                for (CheckBox item : checks) if (item.isChecked()) count++;
                progress.setText(getStringProgress(count));
            });
        }
        action(body, "Open the online Technology Health Check", "https://bnbglobal.net/assessment");
        action(body, "Contact B&B Global", "https://bnbglobal.net/contact");
    }
    private String getStringProgress(int count) { return count + " of " + ITEMS.length + " ready"; }
    private void heading(LinearLayout body, String text, int size) {
        TextView title = label(body, text, true);
        title.setTextSize(size);
    }
    private TextView label(LinearLayout body, String text, boolean heading) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(16);
        view.setAccessibilityHeading(heading);
        view.setPadding(0, 0, 0, dp(12));
        body.addView(view);
        return view;
    }
    private void action(LinearLayout body, String text, String url) {
        Button button = new Button(this);
        button.setText(text);
        button.setMinHeight(dp(48));
        button.setOnClickListener(v -> {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
            catch (ActivityNotFoundException ex) {
                Toast.makeText(this, "Open bnbglobal.net in your browser.", Toast.LENGTH_LONG).show();
            }
        });
        body.addView(button);
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
