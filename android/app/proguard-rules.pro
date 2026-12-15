# R8 keep rules for the release build (app/build.gradle: minifyEnabled true).
# Anything the web page or the system reaches by NAME must be kept, or R8 renames/removes it
# and the feature breaks only in the release build.

# The web app calls these methods through window.AndroidHost (see MainActivity.AndroidHost).
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.geostampcam.mobile.MainActivity$AndroidHost { *; }

# Declared in AndroidManifest.xml (R8 keeps these on its own; listed so the intent is visible).
-keep class com.geostampcam.mobile.MainActivity
-keep class com.geostampcam.mobile.CacheImageProvider

# Readable crash traces in Play Console (upload the mapping file R8 writes).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
