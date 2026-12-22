import math


class Bounded:
    def __init__(self, minimum=None, maximum=None):
        self.minimum = minimum
        self.maximum = maximum

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        try:
            return instance.__dict__[self.name]
        except KeyError:
            raise AttributeError(f"{type(instance).__name__} has no {self.name} yet") from None

    def __set__(self, instance, value):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TypeError(f"{self.name} must be a number, got {type(value).__name__}")
        if not math.isfinite(value):
            raise ValueError(f"{self.name} must be finite, got {value}")
        if self.minimum is not None and value < self.minimum:
            raise ValueError(f"{self.name} must be at least {self.minimum}, got {value}")
        if self.maximum is not None and value > self.maximum:
            raise ValueError(f"{self.name} must be at most {self.maximum}, got {value}")
        instance.__dict__[self.name] = float(value)


class Receiver:
    frequency_mhz = Bounded(minimum=0.1, maximum=30.0)
    gain_db = Bounded(minimum=-20.0, maximum=60.0)

    def __init__(self, frequency_mhz, gain_db):
        self.frequency_mhz = frequency_mhz
        self.gain_db = gain_db
