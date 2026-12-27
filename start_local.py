"""Run the three source services in the foreground using this project's venv."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
from urllib.request import urlopen
import webbrowser

ROOT = Path(__file__).resolve().parent
APP = ROOT / "liveagent-studio"
SCOUT = ROOT / "live_scout_agent"
HOST = "127.0.0.1"
URL = f"http://{HOST}:4173/"
PORTS = (4173, 8765, 8785)


def listening(port):
    try:
        with socket.create_connection((HOST, port), timeout=0.15):
            return True
    except OSError:
        return False


def find_node():
    candidates = [ROOT / ".runtime/node/node.exe", shutil.which("node.exe"),
                  Path.home() / ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe"]
    if not any(p and Path(p).is_file() for p in candidates):
        location = subprocess.run(["powershell.exe", "-NoProfile", "-Command",
            "Get-AppxPackage 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1 -ExpandProperty InstallLocation"],
            capture_output=True, text=True).stdout.strip()
        if location:
            candidates.append(Path(location) / "dependencies/node/bin/node.exe")
    for path in candidates:
        if path and Path(path).is_file():
            version = subprocess.check_output([str(path), "-v"], text=True).strip().lstrip("v")
            if tuple(map(int, version.split(".")[:2])) >= (22, 13):
                return str(path)
    raise SystemExit("请安装 Node.js 22.13 或更新版本后重试。")


def main():
    busy = [str(p) for p in PORTS if listening(p)]
    if len(busy) == len(PORTS):
        try:
            with urlopen(URL, timeout=3) as response:
                if b"LiveAgent Studio" in response.read(65536):
                    print("工作台已在运行", URL)
                    if "--no-browser" not in sys.argv:
                        webbrowser.open(URL)
                    return
        except OSError:
            pass
    if busy:
        raise SystemExit("本机端口已占用，请检查已有服务：" + ", ".join(busy))
    node = find_node()
    if not (APP / "dist/server/index.js").is_file():
        raise SystemExit("缺少前端构建，请先在 liveagent-studio 中运行 npm ci 和 npm run build。")
    children = []
    try:
        children.append(subprocess.Popen([sys.executable, "-m", "live_scout_agent.cli", "start", "--no-browser"],
            cwd=SCOUT, env={**os.environ, "PYTHONPATH": str(SCOUT / "src")}))
        children.append(subprocess.Popen([sys.executable, "local_gateway.py"], cwd=APP))
        children.append(subprocess.Popen([node, "node_modules/vinext/dist/cli.js", "start",
            "--hostname", HOST, "--port", "4173"], cwd=APP))
        deadline = time.monotonic() + 40
        while not all(listening(p) for p in PORTS):
            if any(c.poll() is not None for c in children) or time.monotonic() > deadline:
                raise SystemExit("启动未完成，请查看上方错误信息。")
            time.sleep(0.3)
        print("工作台已就绪", URL, "  在此窗口按 Ctrl+C 可停止服务。", flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(URL)
        while all(c.poll() is None for c in children):
            time.sleep(1)
        raise SystemExit("有服务意外退出，请查看日志。")
    except KeyboardInterrupt:
        pass
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate()
        for child in children:
            child.wait()


if __name__ == "__main__":
    main()

