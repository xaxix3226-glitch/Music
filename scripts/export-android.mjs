// Writes the Android project stored in src/data/androidSource.ts into android/,
// then adds the Gradle files and signing setup needed to build it.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ANDROID_SOURCE_FILES } from '../src/data/androidSource.ts';

const out = 'android';
const write = (path, content) => {
  mkdirSync(dirname(join(out, path)), { recursive: true });
  writeFileSync(join(out, path), content);
};

for (const file of ANDROID_SOURCE_FILES) write(file.path, file.content);

write('settings.gradle.kts', `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "Coda"
include(":app")
`);

write('build.gradle.kts', `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
`);

write('gradle.properties', `android.useAndroidX=true
org.gradle.jvmargs=-Xmx3g
`);

// The same key every time, and a version number that only goes up,
// so a new APK installs over the old one and keeps its data.
appendFileSync(join(out, 'app/build.gradle.kts'), `
android {
    defaultConfig {
        versionCode = System.getenv("VERSION_CODE")!!.toInt()
        versionName = "1.0." + System.getenv("VERSION_CODE")
    }
    signingConfigs {
        create("coda") {
            storeFile = file(System.getenv("KEYSTORE_FILE")!!)
            storePassword = System.getenv("KEYSTORE_PASSWORD")
            keyAlias = "coda"
            keyPassword = System.getenv("KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        getByName("release") {
            signingConfig = signingConfigs.getByName("coda")
        }
    }
}
`);

console.log(`Wrote ${ANDROID_SOURCE_FILES.length} source files to ${out}/`);
