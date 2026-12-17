import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
from settings import dashboard, server_ip


class SettingsTest(unittest.TestCase):
    def test_sample(self):
        config = json.loads((ROOT / "settings.example.json").read_text())
        self.assertEqual(server_ip(config), "192.0.2.10")
        template, names = dashboard(config)
        self.assertEqual(len(names), 4)
        self.assertNotIn(names[0], template)
        self.assertIn("sensor.studio_temperature", template)

    def test_empty_configuration(self):
        template, names = dashboard({})
        self.assertEqual(names, [])
        self.assertIn("'weather': none", template)

    def test_input_constraints(self):
        with self.assertRaises(ValueError):
            dashboard({"weather": "weather.example') }}"})
        with self.assertRaises(ValueError):
            server_ip({"server_ip": "example.invalid/a"})
        with self.assertRaises(ValueError):
            dashboard({"rooms": [{}] * 5})
