plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "co.aria.widget"
    compileSdk = 35

    defaultConfig {
        applicationId = "co.aria.widget"
        minSdk = 26
        targetSdk = 35
        versionCode = 22
        versionName = "3.9"
        testInstrumentationRunner = "co.aria.widget.PruebaMusica"
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") } // las librerías de "Hola Aria", solo para celulares de verdad
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("com.alphacephei:vosk-android:0.3.75@aar") // "Hola Aria" sin internet (Palabra.kt)
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    implementation("io.getstream:stream-webrtc-android:1.3.10") // la cámara de la casa, cifrada y directo a la app (Puente.kt)
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303") // el org.json de Android no funciona en pruebas del PC
}
