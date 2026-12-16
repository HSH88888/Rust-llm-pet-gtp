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
        // 버전 — v4.1.6 (카트 핸들·앞바퀴·팔 연동 · 트랙 위 더미/방해물 제거 · 롤러코스터 정차 ·
        //              바이킹 진자 · 집 10종 추가(20종) · 동쪽 산림욕장 + 나무 20종·꽃 5종)
        versionCode = 437
        versionName = "4.3.7-village-migration-alpha"
        val nativePreview = providers.gradleProperty("nativePreview").orNull == "true"
        manifestPlaceholders["nativePreviewEnabled"] = nativePreview.toString()
        buildConfigField("boolean", "NATIVE_PREVIEW", nativePreview.toString())
        // 순수 러스트 두뇌는 arm64-v8a JNI .so 로 들어간다.
        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    sourceSets["main"].jniLibs.srcDirs("src/main/jniLibs")

    // GTP alpha uses the local debug signer; production signing must use an independent key.
    buildTypes {
        release {
            // 약 1MB 대로 줄이기 위해 R8 + 리소스 축소. GTP 테스트용 디버그 키로 서명한다.
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("debug")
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
