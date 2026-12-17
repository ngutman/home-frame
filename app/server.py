"""Local display service. Only this process talks to Home Assistant."""

import asyncio
import hmac
import io
import json
import os
import secrets
import ssl
import subprocess
from contextlib import suppress
from pathlib import Path

from aiohttp import ClientSession, ClientTimeout, web
from album import catalog, download
from PIL import Image, ImageOps
from settings import dashboard, server_ip

DATA = Path(os.environ.get("FRAME_DATA", "/data"))


async def refresh(app):
    while True:
        try:
            url = (
                (DATA / "album.url").read_text().strip()
                if (DATA / "album.url").exists()
                else ""
            )
            if not url:
                app["catalog"].clear()
                await asyncio.sleep(60)
                continue
            items, videos = await catalog(app["session"], url)
            app["catalog"].clear()
            app["catalog"].update(items)
            print(f"Album synced: {len(items)} photos, skipped {videos} videos")
            await asyncio.sleep(1800)
        except Exception as error:  # noqa: BLE001 - avoid exposing upstream URLs in logs
            # Exceptions from the upstream client may contain private URLs.
            print("Album sync failed:", type(error).__name__)
            await asyncio.sleep(120)


def resize(source):
    with Image.open(source) as im:
        im.draft("RGB", (1600, 1600))
        im.thumbnail((1600, 1600))
        out = io.BytesIO()
        ImageOps.exif_transpose(im).convert("RGB").save(out, "JPEG", quality=88)
        return out.getvalue()


async def status(request):
    async with request.app["session"].post(
        "http://supervisor/core/api/template",
        json={"template": request.app["template"]},
        headers={"Authorization": "Bearer " + os.environ["SUPERVISOR_TOKEN"]},
    ) as response:
        if response.status != 200:
            raise web.HTTPServiceUnavailable()
        data = json.loads(await response.text())
    data["names"] = request.app["names"]
    return web.json_response(data)


async def album(request):
    return web.json_response(sorted(request.app["catalog"]))


async def photo(request):
    source = request.app["catalog"].get(request.match_info["key"])
    if not source:
        raise web.HTTPNotFound()
    try:
        raw = await download(request.app["session"], source)
        data = await asyncio.to_thread(resize, io.BytesIO(raw))
    except Exception as error:  # noqa: BLE001 - avoid exposing upstream URLs in logs
        print("Photo failed:", type(error).__name__)
        raise web.HTTPBadGateway() from None
    return web.Response(body=data, content_type="image/jpeg")


@web.middleware
async def authorize(request, handler):
    given = request.headers.get("Authorization", "").encode()
    if not hmac.compare_digest(given, request.app["auth"]):
        raise web.HTTPUnauthorized()
    response = await handler(request)
    response.headers["Cache-Control"] = "no-store"
    return response


async def session(app):
    async with ClientSession(timeout=ClientTimeout(total=15)) as client:
        app["session"] = client
        app["catalog"] = {}
        task = asyncio.create_task(refresh(app))
        yield
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


def main():
    os.umask(0o077)
    settings = json.loads((DATA / "settings.json").read_text())
    ip = server_ip(settings)
    template, names = dashboard(settings)
    token = DATA / "frame.key"
    if not token.exists():
        token.write_text(secrets.token_hex(32))
    cert, key = DATA / "server.crt", DATA / "server.key"
    if not cert.exists():
        subprocess.run(
            [
                "openssl",
                "req",
                "-x509",
                "-nodes",
                "-newkey",
                "rsa:2048",
                "-keyout",
                str(key),
                "-out",
                str(cert),
                "-days",
                "3650",
                "-subj",
                "/CN=Home Frame",
                "-addext",
                f"subjectAltName=IP:{ip}",
            ],
            check=True,
            stderr=subprocess.DEVNULL,
        )
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    app = web.Application(middlewares=[authorize])
    app["template"], app["names"] = template, names
    app["auth"] = b"Bearer " + token.read_bytes()
    app.cleanup_ctx.append(session)
    app.add_routes(
        [
            web.get("/status", status),
            web.get("/album", album),
            web.get("/photo/{key:[0-9a-f]+}", photo),
        ]
    )
    web.run_app(
        app,
        host=os.environ.get("FRAME_BIND", "0.0.0.0"),
        port=8743,
        ssl_context=context,
        access_log=None,
    )


if __name__ == "__main__":
    main()
