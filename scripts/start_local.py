"""Start Wameed locally with verified services and shared port configuration."""
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "dev.config.json"

children = []
logs = []
exit_code = 0


def load_config():
    with CONFIG_PATH.open(encoding="utf-8") as file:
        config = json.load(file)

    for name in ("backend", "frontend"):
        host = config[name]["host"]
        port = int(config[name]["port"])
        if host not in ("127.0.0.1", "localhost"):
            raise RuntimeError(f"إعداد host غير آمن أو غير مدعوم: {name}")
        if not 1024 <= port <= 65535:
            raise RuntimeError(f"رقم المنفذ غير صالح: {name}")
        config[name]["port"] = port

    if config["backend"]["port"] == config["frontend"]["port"]:
        raise RuntimeError("منفذ الخلفية والواجهة يجب أن يكونا مختلفين.")

    return config


def listening(host, port):
    try:
        with socket.create_connection((host, port), timeout=0.4):
            return True
    except OSError:
        return False


def get_json(url):
    try:
        request = urllib.request.Request(
            url,
            headers={"Accept": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=2) as response:
            if response.status != 200:
                return None
            return json.loads(response.read().decode("utf-8"))
    except (OSError, ValueError, urllib.error.URLError):
        return None


def healthy_api(url):
    data = get_json(url)
    return isinstance(data, dict) and data.get("status") == "healthy"


def page_ready(url):
    try:
        with urllib.request.urlopen(url, timeout=2) as response:
            return response.status == 200
    except (OSError, urllib.error.URLError):
        return False


def wait_until(check, seconds, description):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if any(process.poll() is not None for process in children):
            raise RuntimeError(
                "توقف أحد أجزاء المشروع أثناء التشغيل. راجع work/local-server."
            )
        if check():
            return
        time.sleep(0.25)
    raise RuntimeError(
        f"انتهت مهلة انتظار {description}. راجع work/local-server."
    )


def start(command, cwd, filename):
    folder = ROOT / "work" / "local-server"
    folder.mkdir(parents=True, exist_ok=True)
    log = (folder / filename).open("a", encoding="utf-8")
    logs.append(log)
    process = subprocess.Popen(
        command,
        cwd=cwd,
        stdout=log,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    children.append(process)


def stop(*_):
    raise KeyboardInterrupt


signal.signal(signal.SIGTERM, stop)


try:
    config = load_config()

    backend_host = config["backend"]["host"]
    backend_port = config["backend"]["port"]
    frontend_host = config["frontend"]["host"]
    frontend_port = config["frontend"]["port"]

    backend_url = f"http://{backend_host}:{backend_port}"
    frontend_url = f"http://{frontend_host}:{frontend_port}"
    api_url = backend_url + "/api/health"
    proxy_url = frontend_url + "/api/health"

    npm = shutil.which("npm")
    if not npm:
        for candidate in ("/opt/homebrew/bin/npm", "/usr/local/bin/npm"):
            if Path(candidate).is_file():
                npm = candidate
                break

    if not npm:
        raise RuntimeError("Node.js و npm غير متوفرين.")

    os.environ["PATH"] = (
        str(Path(npm).parent) + os.pathsep + os.environ.get("PATH", "")
    )

    if not (ROOT / "frontend/node_modules/vite").is_dir():
        raise RuntimeError("ملفات الواجهة غير موجودة. نفّذ npm install داخل frontend.")

    # Backend: reuse only a verified Wameed API.
    if listening(backend_host, backend_port):
        if not healthy_api(api_url):
            raise RuntimeError(
                f"المنفذ {backend_port} مشغول بخدمة ليست API وميض الصحيحة. "
                "لن نوقفها تلقائياً."
            )
        print("تم التحقق من API موجودة مسبقاً.")
    else:
        start(
            [sys.executable, "run_server.py"],
            ROOT / "backend",
            "api.log",
        )
        wait_until(
            lambda: healthy_api(api_url),
            60,
            "جاهزية API",
        )
        print("API جاهزة وتم التحقق من /api/health.")

    # Frontend: reuse only when both the page and its API proxy work.
    if listening(frontend_host, frontend_port):
        if not page_ready(frontend_url):
            raise RuntimeError(
                f"المنفذ {frontend_port} مشغول لكن الواجهة لا تستجيب بشكل صحيح. "
                "لن نوقف العملية الموجودة."
            )
        if not healthy_api(proxy_url):
            raise RuntimeError(
                "الواجهة الموجودة لا تمرر طلبات API إلى خلفية وميض الصحيحة. "
                "لن نوقف العملية الموجودة."
            )
        print("تم التحقق من الواجهة والـ API proxy الموجودين مسبقاً.")
    else:
        start(
            [
                npm, "run", "dev", "--",
                "--host", frontend_host,
                "--port", str(frontend_port),
                "--strictPort",
            ],
            ROOT / "frontend",
            "frontend.log",
        )
        wait_until(
            lambda: page_ready(frontend_url) and healthy_api(proxy_url),
            90,
            "جاهزية الواجهة واتصال API proxy",
        )
        print("الواجهة جاهزة والاتصال بالخلفية ناجح.")

    print(
        "\nوميض جاهز وتم التحقق من الاتصال:"
        f"\nالواجهة: {frontend_url}"
        f"\nالخلفية: {backend_url}"
        f"\nفحص الاتصال: {proxy_url}"
        "\n\nاترك هذه النافذة مفتوحة أثناء الاستخدام."
        "\nلإيقاف العمليات التي بدأها هذا المشغّل اضغط Control + C.\n",
        flush=True,
    )

    if os.environ.get("WAMEED_NO_BROWSER") != "1":
        subprocess.run(["open", frontend_url], check=False)

    while children:
        if any(process.poll() is not None for process in children):
            raise RuntimeError(
                "توقف أحد أجزاء المشروع. راجع work/local-server."
            )
        time.sleep(1)

except KeyboardInterrupt:
    print("\nتم إيقاف تشغيل وميض.", flush=True)

except Exception as exc:
    print(f"خطأ: {exc}", file=sys.stderr, flush=True)
    exit_code = 1

finally:
    # Stop only process groups created by this launcher.
    for process in children:
        if process.poll() is None:
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass

    for process in children:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass

    for log in logs:
        log.close()

sys.exit(exit_code)
