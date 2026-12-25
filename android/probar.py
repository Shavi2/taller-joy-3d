"""Prueba el APK en un Android de verdad (emulado): lo instala, lo usa como una persona y deja capturas en capturas/.

Uso, con adb y pip install websocket-client:
    python3 android/probar.py pruebas.apk Taller-JOY.apk
    python3 android/probar.py pruebas.apk --cambios
"""
import json
import pathlib
import re
import subprocess
import sys
import time
import traceback
import urllib.request
import xml.etree.ElementTree as ET

import websocket

APP = "es.tallerjoy.app"
FOTOS = pathlib.Path("capturas")
FOTOS.mkdir(exist_ok=True)
fallos = 0


def adb(*a, crudo=False):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=180)
    return r.stdout if crudo else (r.stdout + r.stderr).decode(errors="replace").strip()


def ok(bien, texto):
    global fallos
    fallos += not bien
    print("ok " if bien else "MAL", texto, flush=True)


def foto(nombre):
    libre = int(re.search(r"MemAvailable:\s+(\d+)", pathlib.Path("/proc/meminfo").read_text())[1]) // 1024
    print(f"    [{nombre}; memoria libre: {libre} MB]", flush=True)
    (FOTOS / f"{nombre}.png").write_bytes(adb("exec-out", "screencap", "-p", crudo=True))


class Pagina:
    """La página que hay dentro de la app, por el puerto de depuración de la versión de pruebas."""

    def __init__(self):
        for _ in range(60):
            pid = adb("shell", "pidof", APP)  # en el emulador, las demás apps también abren su puerto
            if pid.isdigit() and f"@webview_devtools_remote_{pid}" in adb("shell", "cat", "/proc/net/unix"):
                self.pid = pid
                adb("forward", "tcp:9222", f"localabstract:webview_devtools_remote_{pid}")
                try:
                    p = [q for q in json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=10)) if "index.html" in q["url"]]
                    if p:
                        self.ws = websocket.create_connection(p[0]["webSocketDebuggerUrl"], suppress_origin=True, timeout=120)
                        self.n = 0
                        self.espera("self.App && App.view && document.querySelector('#grid .card')")
                        self.js("App.view.quiet=true")  # sin animaciones: el emulador dibuja sin tarjeta gráfica
                        return
                except OSError:
                    pass
            time.sleep(2)
        foto("z-no-aparece")
        raise RuntimeError(f"la página no aparece; delante está {arriba()}")

    def manda(self, metodo, **p):
        try:
            return self._manda(metodo, **p)
        except websocket.WebSocketConnectionClosedException:
            print("    conexión cortada:", estado(), flush=True)
            if adb("shell", "pidof", APP) != self.pid:
                raise
            Pagina.__init__(self)  # la app sigue abierta: se ha cortado el «cable», no la app
            return self._manda(metodo, **p)

    def _manda(self, metodo, **p):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": metodo, "params": p}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.n:
                return m.get("result", m)

    def js(self, x):
        r = self.manda("Runtime.evaluate", expression=x, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", str(r)))
        return r["result"].get("value")

    def espera(self, x, segundos=60):
        fin = time.time() + segundos
        while time.time() < fin:
            if self.js(f"!!({x})"):
                time.sleep(0.4)
                return True
            time.sleep(0.3)
        return False

    def toca(self, selector):
        x, y = self.js(f"(()=>{{const e=document.querySelector({json.dumps(selector)});e.scrollIntoView({{block:'center'}});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
        self.manda("Input.synthesizeTapGesture", x=x, y=y)
        time.sleep(0.7)


def pulsa(texto, segundos=15):
    """Toca en la pantalla el primer elemento con ese texto: para las pantallas del propio Android."""
    fin = time.time() + segundos
    while time.time() < fin:
        adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
        try:
            for e in ET.fromstring(adb("shell", "cat", "/sdcard/ui.xml")).iter("node"):
                if texto.lower() in (e.get("text", "").lower(), e.get("content-desc", "").lower()):
                    a, b, c, d = map(int, re.findall(r"\d+", e.get("bounds")))
                    adb("shell", "input", "tap", str((a + c) // 2), str((b + d) // 2))
                    time.sleep(2)
                    return True
        except ET.ParseError:
            pass
        time.sleep(1)
    return False


def en_pantalla():
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    try:
        return [t for e in ET.fromstring(adb("shell", "cat", "/sdcard/ui.xml")).iter("node") for t in (e.get("text"), e.get("content-desc")) if t]
    except ET.ParseError:
        return []


def abre(*extra):
    return adb("shell", "am", "start", "-W", "-n", f"{APP}/.MainActivity", *extra)


def estado():
    """Qué lleva poco tiempo en marcha: así se ve si se ha reiniciado Android, el «cable» (adbd) o la app."""
    return re.sub(r"\s+", " ", adb("shell", "uptime -p; ps -A -o PID,ETIME,NAME | grep -E 'adbd|system_server|surfaceflinger|zygote64|tallerjoy'"))


def enganches():
    """Los almacenes de otras apps que usa la nuestra: si la otra se cierra o se actualiza, Android cierra también esta."""
    quien, r = "", []
    for x in adb("shell", "dumpsys", "activity", "providers").splitlines():
        if m := re.search(r"ContentProviderRecord\{\S+ \S+ (\S+)\}", x):
            quien = m[1]
        elif re.search(rf"-> \d+:{re.escape(APP)}/", x):
            r.append(quien + " " + " ".join(x.split()[2:]))
    return r


def arriba():
    return re.sub(r"\s+", " ", " ".join(re.findall(r"(?:topResumedActivity|mResumedActivity)[=:].*", adb("shell", "dumpsys", "activity", "activities"))))[:200]


def cama(p, modelo):
    p.js(f"App.load([],{{fresh:true,name:''}});App.show('buscar');App.previewId('{modelo}')")
    p.espera("!document.querySelector('#f-d').textContent.includes('Calculando')")


def mata():
    """Lo que hace Android con una app que no está a la vista cuando falta memoria."""
    adb("shell", "am", "kill", APP)
    time.sleep(1)
    if adb("shell", "pidof", APP):
        adb("shell", f"run-as {APP} sh -c 'kill -9 $(pidof {APP})'")
        time.sleep(1)
    return not adb("shell", "pidof", APP)


def registro():
    """Lo que ha escrito la app en el registro de Android."""
    r = adb("logcat", "-d")
    for linea in [x for x in r.splitlines() if re.search(r"\sE\s+TallerJOY|FATAL|Fatal signal|ANR in|\sE\s+AndroidRuntime|es\.tallerjoy\.app.*has died|(Kill|Killing|Start proc) .*es\.tallerjoy", x)][-40:]:
        print("   ", linea[:300])
    return r


def pasos():
    # 1. La versión que se publica se instala y arranca
    print(adb("install", "-r", sys.argv[2]))
    print(abre())
    time.sleep(8)
    ok(APP in arriba(), "la versión firmada se abre: " + arriba())
    ok("INTERNET" not in adb("shell", "dumpsys", "package", APP), "no pide permiso de internet")
    foto("0-publicada")
    adb("uninstall", APP)

    # 2. La de pruebas, por dentro
    print(adb("install", "-r", sys.argv[1]))
    abre()
    p = Pagina()
    print(p.js("navigator.userAgent"))
    p.espera("!document.querySelector('#f-d').textContent.includes('Calculando')")
    ok(p.js("!App.view.dead"), "hay gráficos 3D")
    ok(p.js("S.conWorker"), "la geometría va en segundo plano")
    ok(p.js("document.fonts.load('800 20px \"M PLUS Rounded 1c\"','Año').then(f=>f.length)") > 0 and p.js("document.fonts.load('20px \"Titan One\"','Año').then(f=>f.length)") > 0, "las letras van dentro")
    print("    usa de otras apps:", enganches())  # con «s1», si la otra se reinicia, Android cierra también esta: lo hacía el WebView de 2023
    fuera = p.js("performance.getEntriesByType('resource').map(r=>r.name).filter(n=>!n.startsWith(location.origin)&&!n.startsWith('blob:')&&!n.startsWith('data:'))")
    ok(not fuera, f"no pide nada a internet: {fuera}")
    time.sleep(2)
    foto("1-buscar")

    # 3. Crear con el dedo
    p.toca("#tab-crear")
    p.toca('.tile[data-i="0"]')
    ok(p.js("App.nodes.length") == 1, "tocar una forma la añade")
    foto("2-crear")
    p.toca("[data-do=imagen]")
    time.sleep(3)
    quien = arriba()
    ok(APP not in quien, "elegir imagen abre el selector: " + quien)
    foto("3-selector")
    adb("shell", "input", "keyevent", "4")
    time.sleep(2)
    p.toca("[data-do=imagen]")
    time.sleep(3)
    ok(APP not in arriba(), "y se puede volver a abrir después de cancelar")
    adb("shell", "input", "keyevent", "4")
    time.sleep(2)

    # 4. Un modelo de bloques hasta Descargas
    cama(p, "coche-bloques")
    time.sleep(1)
    foto("4-coche")
    p.toca("#f-pr")
    p.espera("App.tab==='imprimir' && App.printState().camas.length===5")
    time.sleep(2)
    foto("5-imprimir")
    p.toca("#i-dl")
    ok(p.espera("document.querySelector('#toast').innerText.includes('Guardado «')", 40), "aviso: " + str(p.js("document.querySelector('#toast').innerText")).replace("\n", " "))
    foto("6-guardado")
    print(adb("shell", "ls -l '/sdcard/Download/Taller JOY/'"))
    adb("pull", "/sdcard/Download/Taller JOY/bloques gris.stl", "gris.stl")
    d = pathlib.Path("gris.stl").read_bytes() if pathlib.Path("gris.stl").exists() else b""
    ok(len(d) > 84 and len(d) == 84 + 50 * int.from_bytes(d[80:84], "little"), f"el STL está entero en Descargas: {len(d)} bytes")
    p.toca("#toast button")
    time.sleep(3)
    quien = arriba()
    ok(APP not in quien, "compartir abre el menú de Android: " + quien)
    visto = en_pantalla()
    ok(any("bloques gris.stl" in t for t in visto) and "Taller JOY" not in visto, f"con el nombre del archivo y sin ofrecerse a sí misma: {visto[:14]}")
    foto("7-compartir")
    adb("shell", "input", "keyevent", "4")
    time.sleep(2)
    p.toca("#i-zip")
    p.espera("document.querySelector('#toast').innerText.includes('.zip')", 40)
    ok("Coche de bloques.zip" in adb("shell", "ls '/sdcard/Download/Taller JOY/'"), "y el ZIP con todas las camas")

    # 5. Abrir un STL desde otra app
    fila = re.search(r"_id=(\d+), _display_name=bloques gris\.stl", adb("shell", "content query --uri content://media/external/downloads --projection _id:_display_name"))
    ok(bool(fila), "el archivo aparece en la lista de Descargas")
    if fila:
        abre("-a", "android.intent.action.VIEW", "-d", f"content://media/external/downloads/{fila[1]}", "-t", "model/stl", "--grant-read-uri-permission")
        ok(p.espera("App.nodes.length===1 && App.nodes[0].t==='mesh' && App.tab==='imprimir'", 40), "abrir un STL desde otra app: " + str(p.js("App.name+' · '+document.querySelector('#p-imprimir').innerText.slice(0,60)")).replace("\n", " "))
    ok(APP in adb("shell", "cmd package query-activities --brief -a android.intent.action.VIEW -d content://algo/x -t model/stl"), "sale en «Abrir con»")

    p.js("App.load([],{fresh:true,name:''});App.show('crear');App.seg('pal')")
    time.sleep(1)
    p.toca("[data-do=archivo]")
    time.sleep(3)
    print("    selector:", en_pantalla()[:25])
    ok(pulsa("Taller JOY") and pulsa("bloques gris.stl") and p.espera("App.nodes.length===1 && App.nodes[0].t==='mesh' && App.tab==='imprimir'", 40), "«Archivo 3D» abre un STL elegido en el móvil: " + str(p.js("App.name")))
    p.js("App.show('buscar')")
    p.js("(()=>{const q=document.querySelector('#q');q.value='dinosaurio';q.dispatchEvent(new Event('input',{bubbles:true}))})()")
    p.espera("document.querySelector('.sitios a')")
    p.toca(".sitios a:nth-child(2)")
    time.sleep(4)
    ok(APP not in arriba(), "los enlaces se abren en el navegador: " + arriba())
    adb("shell", "am", "force-stop", "com.android.chrome")
    p.js("(()=>{const q=document.querySelector('#q');q.value='';q.dispatchEvent(new Event('input',{bubbles:true}))})()")
    abre()

    # 6. Guardar en Mis modelos y no perder nada al cerrar
    cama(p, "pato-bloques")
    p.js("App.take('crear')")
    p.espera("App.tab==='crear' && App.nodes.length===14")
    p.toca("#b-save")
    ok(p.espera("document.querySelector('#toast').innerText.includes('Mis modelos')", 40), "guardar en Mis modelos")
    adb("shell", "input", "keyevent", "4")
    time.sleep(1)
    ok(p.js("App.tab") == "buscar", "Atrás vuelve a Buscar")
    adb("shell", "input", "keyevent", "4")
    time.sleep(2)
    ok(APP not in arriba(), "y otra vez Atrás sale: " + arriba())
    adb("shell", "am", "force-stop", APP)
    abre()
    p = Pagina()
    ok(p.js("App.nodes.length") == 14 and p.js("App.LS.get('mis',[]).length") == 1, "tras cerrar la app siguen el diseño y los modelos guardados")


def cambios():
    """En otro Android y recién arrancado: modo oscuro, guardar preguntando y girar el móvil."""
    print(adb("install", "-r", sys.argv[1]))
    abre()
    p = Pagina()
    print(p.js("navigator.userAgent"))
    print("    usa de otras apps:", enganches())  # con «s1», si la otra se reinicia, Android cierra también esta: lo hacía el WebView de 2023
    cama(p, "castillo-bloques")
    p.toca("#f-pr")
    p.espera("App.tab==='imprimir' && App.printState().camas.length===6")
    p.js("self.marca=1")
    adb("shell", "cmd", "uimode", "night", "yes")
    time.sleep(3)
    ok(p.js("self.marca===1 && App.tab==='imprimir' && matchMedia('(prefers-color-scheme:dark)').matches"), "sigue el modo oscuro del móvil sin reiniciarse")
    ok(p.js("getComputedStyle(document.body).backgroundColor") == "rgb(12, 32, 48)", "y la página es oscura")
    foto("a-oscuro-imprimir")
    p.js("App.show('crear')")
    p.js("new Promise(r=>{const i=new Image;i.onload=i.onerror=r;i.src='formas.webp'})")
    time.sleep(3)
    foto("b-oscuro-crear")
    adb("shell", "cmd", "uimode", "night", "no")
    time.sleep(2)

    # En Android 8 y 9 no hay carpeta directa: pregunta dónde guardar
    adb("shell", "am", "force-stop", APP)
    abre("--ez", "preguntar", "true")
    p = Pagina()
    cama(p, "dado")
    p.js("App.take('imprimir')")
    p.espera("App.tab==='imprimir' && App.printState().camas.length===1")
    time.sleep(1)
    p.toca("#i-dl")
    time.sleep(3)
    foto("c-preguntar")
    print("    pantalla:", en_pantalla()[:25])
    ok(pulsa("Save") and p.espera("document.querySelector('#toast').innerText.includes('Guardado «Dado')", 30), "preguntando dónde: " + str(p.js("document.querySelector('#toast').innerText")).replace("\n", " "))

    # Con poca memoria, Android cierra la app mientras se elige: al volver tiene que terminar lo que estaba haciendo
    p.toca("#i-dl")
    time.sleep(3)
    ok(mata(), "Android cierra la app mientras se elige dónde guardar")
    ok(pulsa("Save"), "el selector sigue ahí")
    p = Pagina()
    ok(p.espera("document.querySelector('#toast').textContent.includes('Guardado «Dado')", 30), "y aun así guarda y avisa: " + str(p.js("document.querySelector('#toast').textContent")))
    bytes_ = re.findall(r"\s(\d+) \d{4}-\S+ \S+ \S*(?:Dado.*\.stl)", adb("shell", "ls -l /sdcard/Download/"))
    ok(len(bytes_) == 2 and len(set(bytes_)) == 1 and int(bytes_[0]) > 84, f"los dos archivos están enteros: {bytes_}")
    p.js("App.load([],{fresh:true,name:''});App.show('crear');App.seg('pal')")
    time.sleep(1)
    p.toca("[data-do=archivo]")
    time.sleep(3)
    ok(mata(), "Android cierra la app mientras se elige un archivo")
    ok(pulsa("Dado.stl"), "el selector sigue ahí")
    p = Pagina()
    ok(p.espera("App.nodes.length===1 && App.nodes[0].t==='mesh' && App.tab==='imprimir'", 40), "y aun así lo abre: " + str(p.js("App.name")))

    # Girar, al final
    p.js("App.show('crear');self.marca=1")
    adb("shell", "settings", "put", "system", "accelerometer_rotation", "0")
    adb("shell", "settings", "put", "system", "user_rotation", "1")
    time.sleep(4)
    ok(p.js("self.marca===1 && innerWidth>innerHeight && App.tab==='crear' && App.nodes.length===1"), "al girar el móvil no se pierde nada")
    foto("d-tumbado")


incompleta = False
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")  # «El launcher no responde» taparía la app
time.sleep(120 if "--cambios" in sys.argv else 30)  # recién arrancado, Android reinicia los servicios de Google, y con ellos esta app
try:
    cambios() if "--cambios" in sys.argv else pasos()
except Exception as e:  # que siempre se vea qué ha pasado en el móvil
    if adb("get-state") != "device":  # se ha caído el emulador entero: no es culpa de la app, pero tampoco está comprobado
        incompleta = True
        print("::warning::El emulador se ha cerrado solo: queda sin comprobar lo que faltaba de esta prueba")
    else:
        ok(False, f"la prueba se ha cortado: {type(e).__name__}: {e}")
    traceback.print_exc()
if adb("get-state") == "device":
    ok(not re.search(r"(Process:|Fatal signal|ANR in).*tallerjoy|se ha cerrado por un fallo", registro()), "la app no ha fallado por dentro")
print("fallos:", fallos, "· prueba sin terminar" if incompleta else "")
sys.exit(1 if fallos or incompleta else 0)
