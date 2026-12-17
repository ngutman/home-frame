"""Read only the supplied Google Photos shared album. No login or Google cookies."""

import asyncio
import hashlib
import json
import re
from urllib.parse import urlsplit

RPC = "https://photos.google.com/u/0/_/PhotosUi/data/batchexecute"
REQUEST = re.compile(
    r'snAcKc[^}]*?request:\s*\[\s*"([\w-]+)"\s*,\s*null\s*,\s*null\s*,\s*"([\w-]+)"'
)
PAGE = re.compile(
    r"AF_initDataCallback\(\{key: 'ds:\d+',\s*hash: '[^']*',\s*data:(?=\[null,\[\[)"
)


def first_page(html):
    for match in PAGE.finditer(html):
        page = json.JSONDecoder().raw_decode(html, match.end())[0]
        if page[1] and str(page[1][0][1][0]).startswith(
            "https://lh3.googleusercontent.com/"
        ):
            return page
    raise ValueError("No photo entries")


async def next_page(client, album, auth, token):
    query = {"rpcids": "snAcKc", "source-path": "/share/" + album}
    params = json.dumps([album, token, None, auth], separators=(",", ":"))
    payload = {"f.req": json.dumps([[["snAcKc", params, None, "generic"]]])}
    headers = {
        "Origin": "https://photos.google.com",
        "Referer": f"https://photos.google.com/share/{album}?key={auth}",
    }
    async with client.post(
        RPC, params=query, data=payload, headers=headers, allow_redirects=False
    ) as r:
        r.raise_for_status()
        for line in (await r.text()).splitlines():
            if line.startswith("[["):
                for row in json.loads(line):
                    if row[:2] == ["wrb.fr", "snAcKc"]:
                        return json.loads(row[2])
    raise ValueError("Missing page")


async def catalog(client, url):
    if not re.fullmatch(r"https://photos\.app\.goo\.gl/[\w-]+", url):
        raise ValueError("Expected a short share link")
    async with client.get(url) as r:
        r.raise_for_status()
        html = await r.text()
    page = first_page(html)
    request = REQUEST.search(html)
    photos, seen = {}, set()
    video_count = 0
    while True:
        for item in page[1]:
            if len(item) > 9 and isinstance(item[9], dict) and "76647426" in item[9]:
                video_count += 1
                continue
            base = item[1][0]
            parts = urlsplit(base)
            if parts.scheme != "https" or parts.netloc != "lh3.googleusercontent.com":
                continue
            key = hashlib.sha256(item[0].encode()).hexdigest()[:24]
            photos[key] = base + "=w1600-h1600"
        token = page[2]
        if not token:
            return photos, video_count
        if not request or token in seen or len(seen) > 100:
            raise ValueError("Incomplete pagination")
        seen.add(token)
        await asyncio.sleep(0.4)
        page = await next_page(client, *request.groups(), token)


async def download(client, url):
    async with client.get(url, allow_redirects=False) as response:
        if response.status != 200 or response.content_type not in (
            "image/jpeg",
            "image/png",
            "image/webp",
        ):
            raise ValueError("Invalid image response")
        return await response.read()
