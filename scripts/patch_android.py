"""Patch Capacitor-generated Android project for true fullscreen landscape game play
and generate all mipmap launcher icons from www/icon-512.png.
"""
from pathlib import Path
import re
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ANDROID = ROOT / "android" / "app" / "src" / "main"
RES = ANDROID / "res"
ICON_SRC = ROOT / "www" / "icon-512.png"


def patch_manifest() -> None:
    manifest_path = ANDROID / "AndroidManifest.xml"
    text = manifest_path.read_text(encoding="utf-8")

    # Force sensorLandscape on MainActivity so phones rotate smoothly either side
    if 'android:screenOrientation=' not in text:
        text = re.sub(
            r'(<activity\b[^>]*android:name="\.MainActivity"[^>]*)(>)',
            r'\1\n            android:screenOrientation="sensorLandscape"\2',
            text,
            count=1,
            flags=re.S,
        )
    else:
        text = re.sub(
            r'android:screenOrientation="[^"]*"',
            'android:screenOrientation="sensorLandscape"',
            text,
        )

    manifest_path.write_text(text, encoding="utf-8")
    print("[patch] AndroidManifest.xml -> sensorLandscape")


def patch_styles() -> None:
    styles_path = RES / "values" / "styles.xml"
    styles_xml = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="colorPrimary">#14110e</item>
        <item name="colorPrimaryDark">#14110e</item>
        <item name="colorAccent">#f2be49</item>
        <item name="android:windowBackground">#14110e</item>
        <item name="android:statusBarColor">#14110e</item>
        <item name="android:navigationBarColor">#14110e</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:windowBackground">#14110e</item>
        <item name="android:statusBarColor">#14110e</item>
        <item name="android:navigationBarColor">#14110e</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#14110e</item>
        <item name="android:windowFullscreen">true</item>
    </style>
</resources>
"""
    styles_path.parent.mkdir(parents=True, exist_ok=True)
    styles_path.write_text(styles_xml, encoding="utf-8")
    print("[patch] styles.xml -> dark fullscreen + cutout shortEdges")

    bg_path = RES / "values" / "ic_launcher_background.xml"
    bg_path.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#14110e</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )
    print("[patch] ic_launcher_background.xml -> #14110e")


def patch_main_activity() -> None:
    candidates = list((ANDROID / "java").rglob("MainActivity.java"))
    if not candidates:
        raise FileNotFoundError("MainActivity.java not found under android/app/src/main/java")

    ma_path = candidates[0]
    src = ma_path.read_text(encoding="utf-8")
    pkg_match = re.search(r"package\s+([\w.]+);", src)
    pkg = pkg_match.group(1) if pkg_match else "com.sheepovertime.cultgame"

    new_java = f"""package {pkg};

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {{
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }}
        if (this.bridge != null && this.bridge.getWebView() != null) {{
            android.webkit.WebSettings ws = this.bridge.getWebView().getSettings();
            ws.setLoadWithOverviewMode(false);
            ws.setUseWideViewPort(true);
            ws.setTextZoom(100);
        }}
        enableImmersiveFullscreen();
    }}

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {{
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {{
            enableImmersiveFullscreen();
        }}
    }}

    private void enableImmersiveFullscreen() {{
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {{
            controller.hide(WindowInsetsCompat.Type.systemBars());
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }} else {{
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }}
    }}
}}
"""
    ma_path.write_text(new_java, encoding="utf-8")
    print(f"[patch] {ma_path.name} ({pkg}) -> immersive sticky fullscreen + keep screen on")


def generate_icons() -> None:
    if not ICON_SRC.exists():
        print(f"[warn] {ICON_SRC} missing, skipping icon generation")
        return

    src = Image.open(ICON_SRC).convert("RGBA")
    densities = {
        "mdpi": (48, 108),
        "hdpi": (72, 162),
        "xhdpi": (96, 216),
        "xxhdpi": (144, 324),
        "xxxhdpi": (192, 432),
    }

    for density, (std_sz, fg_sz) in densities.items():
        out_dir = RES / f"mipmap-{density}"
        out_dir.mkdir(parents=True, exist_ok=True)

        # Standard square icon
        sq = src.resize((std_sz, std_sz), Image.Resampling.LANCZOS)
        sq.save(out_dir / "ic_launcher.png", "PNG")

        # Round icon with antialiased mask
        mask = Image.new("L", (std_sz * 2, std_sz * 2), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, std_sz * 2 - 1, std_sz * 2 - 1), fill=255)
        mask = mask.resize((std_sz, std_sz), Image.Resampling.LANCZOS)
        rnd = Image.new("RGBA", (std_sz, std_sz), (0, 0, 0, 0))
        rnd.paste(sq, (0, 0), mask)
        rnd.save(out_dir / "ic_launcher_round.png", "PNG")

        # Adaptive foreground icon (68% safe zone so goat horns are never clipped!)
        fg = Image.new("RGBA", (fg_sz, fg_sz), (20, 17, 14, 255))
        inner_sz = int(fg_sz * 0.68)
        inner = src.resize((inner_sz, inner_sz), Image.Resampling.LANCZOS)
        off = (fg_sz - inner_sz) // 2
        fg.paste(inner, (off, off), inner)
        fg.save(out_dir / "ic_launcher_foreground.png", "PNG")

    print("[patch] generated launcher icons for all 5 Android densities")


def main() -> None:
    patch_manifest()
    patch_styles()
    patch_main_activity()
    generate_icons()


if __name__ == "__main__":
    main()
