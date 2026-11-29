// LightIPTV for Android TV: the web app in ../../app is copied into the APK unchanged
// (assets/www), and video plays in Media3 ExoPlayer under a transparent WebView.
import groovy.json.JsonSlurper

plugins { id("com.android.application") }

val appInfo = JsonSlurper().parse(file("../../app/appinfo.json")) as Map<*, *>
val webOut = layout.buildDirectory.dir("generated/web")

android {
    namespace = "tv.lightiptv"
    compileSdk = 34
    defaultConfig {
        applicationId = "tv.lightiptv"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = appInfo["version"] as String
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug") // shortcut: debug key; use a real keystore before any store release
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.srcDir(webOut)
}

val copyWeb by tasks.registering(Sync::class) {
    from("../../app")
    into(webOut.map { it.dir("www") })
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    val media3 = "1.4.1"
    implementation("androidx.media3:media3-exoplayer:$media3")
    implementation("androidx.media3:media3-exoplayer-hls:$media3")
    implementation("androidx.media3:media3-ui:$media3")
}
