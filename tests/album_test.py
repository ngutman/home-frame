import json
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import album


def entry(name, video=False):
    meta = {"76647426": []} if video else {}
    return (
        [name, ["https://lh3.googleusercontent.com/pw/" + name]] + [None] * 7 + [meta]
    )


class SharedAlbumTest(unittest.IsolatedAsyncioTestCase):
    async def test_follow_pages_and_skip_videos_duplicates_and_foreign_urls(self):
        first = [None, [entry("one"), entry("movie", True)], "next"]
        other = entry("other")
        other[1][0] = "https://example.org/file"
        second = [None, [entry("one"), other, entry("two")], None]
        body = (
            "snAcKc request: [\"album\",null,null,\"key\"]} AF_initDataCallback({key: 'ds:1', hash: '2', data:"
            + json.dumps(first, separators=(",", ":"))
            + "});"
        )
        from unittest.mock import MagicMock

        client = MagicMock()
        response = client.get.return_value.__aenter__.return_value
        response.text = AsyncMock(return_value=body)
        response.raise_for_status = MagicMock()
        with patch.object(album, "next_page", AsyncMock(return_value=second)) as follow:
            photos, skipped = await album.catalog(
                client, "https://photos.app.goo.gl/abc"
            )
            follow.assert_awaited_once_with(client, "album", "key", "next")
        self.assertEqual(skipped, 1)
        self.assertEqual(
            list(photos.values()),
            [entry(name)[1][0] + "=w1600-h1600" for name in ("one", "two")],
        )

    async def test_reject_non_album_link(self):
        with self.assertRaises(ValueError):
            await album.catalog(None, "https://example.com/album")


if __name__ == "__main__":
    unittest.main()
