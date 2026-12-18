plugins {
    id("com.android.application")
}

android {
    namespace = "com.hsh88888.rustpet"
    compileSdk = 36

    defaultConfig {
        // Gemini 판은 Claude 판과 나란히 설치되도록 applicationId 를 따로 둔다(JNI 패키지는 그대로).
        applicationId = "com.hsh88888.rustpet.gtp"
        minSdk = 26
        targetSdk = 36
        // CI 가 -PbuildNumber=<실행 번호> 를 넘기면 빌드마다 버전 코드가 올라가 덮어 설치된다.
        // GTP clean Gemini baseline + village reliability changes.
        versionCode = 480
        versionName = "4.8.0"
        // 순수 러스트 두뇌는 arm64-v8a JNI .so 로 들어간다.
        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    sourceSets["main"].jniLibs.srcDirs("src/main/jniLibs")

    // v4.8: 고정 서명 키 — 저장소에는 두지 않는다. CI 가 GitHub 비밀값(GTP_KEYSTORE_B64·GTP_KEYSTORE_PASSWORD)이
    // 있으면 그 키를 풀어 GTP_KEYSTORE 경로로 넘긴다. 없으면 보통 디버그 키로 서명한다.
    val gtpKeystore = System.getenv("GTP_KEYSTORE")
    val gtpPassword = System.getenv("GTP_KEYSTORE_PASSWORD")
    val hasGtpKey = !gtpKeystore.isNullOrEmpty() && !gtpPassword.isNullOrEmpty() && file(gtpKeystore).exists()
    if (hasGtpKey) {
        signingConfigs {
            create("gtp") {
                storeFile = file(gtpKeystore!!)
                storePassword = gtpPassword
                keyAlias = "gtp"
                keyPassword = gtpPassword
            }
        }
    }

    buildTypes {
        debug {
            if (hasGtpKey) signingConfig = signingConfigs.getByName("gtp")
        }
        release {
            // 약 1MB 대로 줄이기 위해 R8 + 리소스 축소. 저장소의 고정 키로 서명한다.
            isMinifyEnabled = true
            isShrinkResources = true
            // Release signing is configured separately by the owner.
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests {
            isReturnDefaultValues = true
            all { it.testLogging { events("passed", "failed", "skipped") } }
        }
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }

    packaging {
        resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}

// AGP 9 는 Kotlin 지원을 기본으로 끼워 넣는다. 이 앱은 표준 Java View 만 쓰므로
// kotlin-stdlib 을 빼서 dex 를 줄인다(APK 슬림).
configurations.configureEach {
    exclude(group = "org.jetbrains.kotlin", module = "kotlin-stdlib")
    exclude(group = "org.jetbrains.kotlin", module = "kotlin-stdlib-jdk8")
    exclude(group = "org.jetbrains.kotlin", module = "kotlin-stdlib-jdk7")
}
