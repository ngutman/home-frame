"""Validate local settings before interpolating any entity ID in a HA template."""

import ipaddress
import re


def server_ip(settings):
    return str(ipaddress.IPv4Address(settings["server_ip"]))


def dashboard(settings):
    def read(entity, attribute=None):
        if not entity:
            return "none"
        if not isinstance(entity, str) or not re.fullmatch(
            r"[a-z][a-z0-9_]*\.[a-z0-9_]+", entity
        ):
            raise ValueError("Invalid entity ID")
        if attribute:
            return f"state_attr('{entity}','{attribute}')"
        return f"states('{entity}')"

    names, readings = [], []
    rooms = settings.get("rooms", [])
    if len(rooms) > 4:
        raise ValueError("The panel supports up to four rooms")
    for room in rooms:
        name = room["name"]
        if not isinstance(name, str) or not 1 <= len(name) <= 18:
            raise ValueError("Room names must contain 1–18 characters")
        names.append(name)
        temp = read(room.get("temperature"))
        humidity = read(room.get("humidity"))
        readings.append(f"[{temp}|float(none),{humidity}|float(none)]")

    weather = settings.get("weather")
    fields = {
        "weather": read(weather),
        "outside": read(weather, "temperature"),
        "sun": read("sun.sun"),
        "rise": read("sun.sun", "next_rising"),
        "set": read("sun.sun", "next_setting"),
        "water": read(settings.get("water"), "current_temperature"),
        "vacuum": read(settings.get("vacuum")),
        "coffee": read(settings.get("coffee")),
        "rooms": "[" + ",".join(readings) + "]",
    }
    template = (
        "{{ {" + ", ".join(f"'{k}': {v}" for k, v in fields.items()) + "} | to_json }}"
    )
    return template, names
