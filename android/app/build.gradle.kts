plugins {
    id("com.android.application")
}

// El número de compilación de GitHub sube solo; en un ordenador vale 1.
val compilacion = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "es.tallerjoy.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "es.tallerjoy.app"
        minSdk = 26
        targetSdk = 34
        versionCode = compilacion
        versionName = "1.$compilacion"
    }

    signingConfigs {
        // La clave no está en el repositorio: la trae clave.sh. Sin ella solo se puede compilar la versión de pruebas.
        create("fija") {
            val clave = file("taller-joy.jks")
            if (clave.exists()) {
                storeFile = clave
                storePassword = "taller-joy"
                keyAlias = "taller-joy"
                keyPassword = "taller-joy"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (file("taller-joy.jks").exists()) signingConfig = signingConfigs.getByName("fija")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // La página es la misma que la de la raíz del repositorio; web.py la deja lista aquí.
    sourceSets["main"].assets.srcDir("build/web")

    lint {
        checkReleaseBuilds = false
    }
}
