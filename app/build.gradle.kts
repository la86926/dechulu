plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Versión: solo cambia appVersion. El versionCode sale de ella (2.0.0 -> 20000).
val appVersion = "2.0.4"
val appVersionCode = appVersion.split(".").map { it.toInt() }.let { (a, b, c) -> a * 10000 + b * 100 + c }

android {
    namespace = "com.luis.dechulu"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.luis.dechulu"
        minSdk = 26
        targetSdk = 36
        versionCode = appVersionCode
        versionName = appVersion
    }

    signingConfigs {
        // Misma clave en cada compilación: las actualizaciones se instalan encima sin desinstalar.
        create("release") {
            val store = System.getenv("RELEASE_STORE_FILE")
            if (store != null) {
                storeFile = file(store)
                storePassword = System.getenv("RELEASE_STORE_PASSWORD")
                keyAlias = System.getenv("RELEASE_KEY_ALIAS")
                keyPassword = System.getenv("RELEASE_KEY_PASSWORD")
            } else {
                storeFile = rootProject.file("keystore/dechulu.jks")
                storePassword = "dechulu-apk"
                keyAlias = "dechulu"
                keyPassword = "dechulu-apk"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    jvmToolchain(17)
}
