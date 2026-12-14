"""Optional digital GPIO monitoring for the aquarium dashboard.

No pins are opened until AQUARIUM_VIBRATION_PIN or AQUARIUM_FLAP_PIN is set.
Inputs only: this module never controls a feeder or other equipment.
"""
import os
import time
from threading import Lock


class SensorStation:
    def __init__(self):
        self.devices = {}
        self.errors = {}
        self.last_vibration = None
        self.lock = Lock()
        for name in ('vibration', 'flap'):
            raw_pin = os.environ.get(f'AQUARIUM_{name.upper()}_PIN', '').strip()
            if not raw_pin:
                continue
            try:
                pin = int(raw_pin)
                if not 2 <= pin <= 27:
                    raise ValueError('GPIO pin must be BCM 2–27')
                from gpiozero import DigitalInputDevice
                active_high = os.environ.get(f'AQUARIUM_{name.upper()}_ACTIVE_HIGH', '0') == '1'
                device = DigitalInputDevice(pin, pull_up=not active_high, bounce_time=0.02)
                self.devices[name] = device
                if name == 'vibration':
                    device.when_activated = self._vibration_detected
            except (ValueError, ImportError, RuntimeError, OSError) as error:
                self.errors[name] = str(error)[:80]

    def _vibration_detected(self):
        with self.lock:
            self.last_vibration = time.monotonic()

    def status(self):
        result = {}
        for name in ('vibration', 'flap'):
            if name in self.errors:
                result[name] = 'GPIO unavailable'
            elif name not in self.devices:
                result[name] = 'not configured'
            elif name == 'vibration':
                with self.lock:
                    recent = self.last_vibration is not None and time.monotonic() - self.last_vibration < 10
                result[name] = 'Vibration detected' if self.devices[name].is_active or recent else 'No recent vibration'
            else:
                result[name] = 'Object detected' if self.devices[name].is_active else 'Clear'
        return result

    def close(self):
        for device in self.devices.values():
            device.close()
