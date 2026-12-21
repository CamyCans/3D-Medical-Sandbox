"""Headless screenshot capture tool with proper mobile device emulation via CDP.

Avoids the Windows OS minimum window width clipping bug (SM_CXMIN = 496px)
by using Chrome DevTools Protocol Emulation.setDeviceMetricsOverride.
Requires only standard library Python and Microsoft Edge or Chrome.
"""

import argparse
import base64
import json
import os
import socket
import subprocess
import time
import urllib.request
from typing import Optional


def find_browser_executable() -> str:
    edge_paths = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    ]
    for p in edge_paths:
        if os.path.exists(p):
            return p
    raise FileNotFoundError("Neither Microsoft Edge nor Google Chrome executable was found.")


def send_ws_frame(sock: socket.socket, message: str) -> None:
    payload = message.encode("utf-8")
    mask = os.urandom(4)
    masked_payload = bytearray(b ^ mask[i % 4] for i, b in enumerate(payload))
    length = len(payload)
    if length <= 125:
        header = bytearray([0x81, 0x80 | length])
    elif length <= 65535:
        header = bytearray([0x81, 0x80 | 126, (length >> 8) & 0xFF, length & 0xFF])
    else:
        header = bytearray([0x81, 0x80 | 127]) + length.to_bytes(8, "big")
    sock.sendall(header + mask + masked_payload)


def recv_ws_frame(sock: socket.socket) -> bytearray:
    header = sock.recv(2)
    if not header:
        return bytearray()
    length = header[1] & 0x7F
    if length == 126:
        length = int.from_bytes(sock.recv(2), "big")
    elif length == 127:
        length = int.from_bytes(sock.recv(8), "big")
    payload = bytearray()
    while len(payload) < length:
        chunk = sock.recv(min(length - len(payload), 65536))
        if not chunk:
            break
        payload.extend(chunk)
    return payload


def capture_screenshot(
    url: str,
    output_path: str,
    width: int = 412,
    height: int = 915,
    mobile: bool = True,
    selector: Optional[str] = None,
    timeout: int = 15,
    port: int = 9222,
    transparent: bool = False
) -> None:
    browser_bin = find_browser_executable()
    proc = subprocess.Popen([
        browser_bin,
        "--headless=new",
        f"--remote-debugging-port={port}",
        "--disable-gpu",
        "--hide-scrollbars",
        url
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    try:
        time.sleep(2)
        tabs_raw = urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=5).read()
        tabs = json.loads(tabs_raw)
        pages = [t for t in tabs if t.get("type") == "page"]
        target = pages[0] if pages else tabs[0]
        ws_url = target["webSocketDebuggerUrl"]
        path = ws_url.split(str(port))[1]

        sock = socket.socket()
        sock.settimeout(10)
        sock.connect(("127.0.0.1", port))
        key = base64.b64encode(os.urandom(16)).decode()
        handshake = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: 127.0.0.1:{port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        sock.sendall(handshake.encode("utf-8"))
        sock.recv(4096)

        # Set device metrics override for true mobile emulation
        send_ws_frame(sock, json.dumps({
            "id": 1,
            "method": "Emulation.setDeviceMetricsOverride",
            "params": {
                "width": width,
                "height": height,
                "deviceScaleFactor": 2 if mobile else 1,
                "mobile": mobile
            }
        }))
        recv_ws_frame(sock)

        if transparent:
            send_ws_frame(sock, json.dumps({
                "id": 99,
                "method": "Emulation.setDefaultBackgroundColorOverride",
                "params": {"color": {"r": 0, "g": 0, "b": 0, "a": 0}}
            }))
            recv_ws_frame(sock)

        # Wait for selector if specified
        if selector:
            expr = f"document.querySelectorAll('{selector}').length"
            for _ in range(timeout * 2):
                time.sleep(0.5)
                send_ws_frame(sock, json.dumps({
                    "id": 2,
                    "method": "Runtime.evaluate",
                    "params": {"expression": expr, "returnByValue": True}
                }))
                raw = recv_ws_frame(sock)
                if b'"id":2' in raw:
                    data = json.loads(raw.decode(errors="ignore"))
                    count = data.get("result", {}).get("result", {}).get("value", 0)
                    if count > 0:
                        break

        # Capture screenshot
        send_ws_frame(sock, json.dumps({
            "id": 3,
            "method": "Page.captureScreenshot",
            "params": {"format": "png"}
        }))

        while True:
            frame_data = recv_ws_frame(sock)
            if b'"id":3' in frame_data:
                data = json.loads(frame_data.decode(errors="ignore"))
                img_b64 = data.get("result", {}).get("data", "")
                img_bytes = base64.b64decode(img_b64)
                break

        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        with open(output_path, "wb") as f:
            f.write(img_bytes)
        print(f"Screenshot successfully saved to: {output_path}")

    finally:
        proc.terminate()
        proc.wait(timeout=5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Capture headless screenshot with device emulation.")
    parser.add_argument("url", help="URL to capture")
    parser.add_argument("output", help="Output PNG path")
    parser.add_argument("--width", type=int, default=412, help="Viewport width")
    parser.add_argument("--height", type=int, default=915, help="Viewport height")
    parser.add_argument("--desktop", action="store_true", help="Capture as desktop instead of mobile")
    parser.add_argument("--transparent", action="store_true", help="Capture with transparent background")
    parser.add_argument("--wait-selector", default=None, help="CSS selector to wait for before capture")
    args = parser.parse_args()

    capture_screenshot(
        url=args.url,
        output_path=args.output,
        width=args.width,
        height=args.height,
        mobile=not args.desktop,
        selector=args.wait_selector,
        transparent=args.transparent
    )
