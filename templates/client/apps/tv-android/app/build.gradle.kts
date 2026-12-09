import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The app's id, its name and the screen it loads, per environment, are product.ts's (tv): cos
// writes them to tv.properties (`pnpm cos client generate`). Nothing of them is written here.
//
//   COS_ENV          the environment this build shows (staging, live); needed when product.ts
//                    declares more than one
//   COS_SCREEN_URL   local development only: another screen address
//                    (http://192.168.0.10:8787/screen, with a debug build). Never for a TV in use.
val tvFile = rootProject.file("tv.properties")
if (!tvFile.exists()) {
    throw GradleException("There is no tv.properties: run `pnpm cos client generate` at the repo's root.")
}
val tv = Properties().apply { tvFile.inputStream().use { load(it) } }
val environments = tv.getProperty("environments", "").split(",").filter { it.isNotBlank() }
val environment = System.getenv("COS_ENV")?.takeIf { it.isNotBlank() }
    ?: environments.singleOrNull()
    ?: throw GradleException("Name the TV app's environment with COS_ENV (${environments.joinToString(", ")}).")
if (environment !in environments) {
    throw GradleException("product.ts has no environment $environment for the TV app (${environments.joinToString(", ")}).")
}
fun setting(key: String): String = tv.getProperty("$environment.$key", "")

/** A string resource's text as aapt reads it: quotes, apostrophes and a leading @ or ? escaped. */
fun androidString(text: String): String =
    text.replace("\\", "\\\\").replace("'", "\\'").replace("\"", "\\\"")
        .replace(Regex("^([@?])"), "\\\\$1")
val screenUrl = System.getenv("COS_SCREEN_URL")?.takeIf { it.isNotBlank() } ?: setting("url")
if (screenUrl.isBlank()) {
    throw GradleException("product.ts gives the $environment TV app no desk to load: `pnpm cos app check` says what to add.")
}

// Release signing reads keystore.properties here (git-ignored). See keystore.properties.example
// and README.md. Without it, assembleRelease makes an unsigned build.
val keystoreFile = rootProject.file("keystore.properties")
val keystore = Properties().apply {
    if (keystoreFile.exists()) keystoreFile.inputStream().use { load(it) }
}

android {
    namespace = "dev.composableos.tv"
    compileSdk = 36

    defaultConfig {
        applicationId = setting("applicationId")
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        resValue("string", "app_name", androidString(setting("name")))
        val quoted = screenUrl.replace("\\", "\\\\").replace("\"", "\\\"")
        buildConfigField("String", "START_URL", "\"$quoted\"")
    }

    signingConfigs {
        if (keystoreFile.exists()) {
            create("release") {
                storeFile = rootProject.file(keystore.getProperty("storeFile"))
                storePassword = keystore.getProperty("storePassword")
                keyAlias = keystore.getProperty("keyAlias")
                keyPassword = keystore.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    buildFeatures {
        buildConfig = true
        resValues = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        // A TV-only app: phone-oriented checks do not fail a release build.
        abortOnError = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}
