import math


class Bounded:
    """A reusable numeric field: Bounded(minimum=None, maximum=None).

    The contract, for every assignment (in __init__ and any time after):
    - The value must be an int or a float. A bool, str, None or anything else
      raises TypeError.
    - It must be finite: NaN or an infinity raises ValueError.
    - It must be within [minimum, maximum], inclusive; a bound of None means
      no limit on that side. Outside raises ValueError, and the message names
      the attribute (for example "gain_db").
    - It is stored as a float, separately for each instance.
    - A rejected assignment leaves the previous value in place.

    Reading the attribute on the class returns the descriptor itself. Reading
    it on an instance that was never assigned raises AttributeError.
    """

    def __init__(self, minimum=None, maximum=None):
        self.minimum = minimum
        self.maximum = maximum

    def __set_name__(self, owner, name):
        pass

    def __get__(self, instance, owner=None):
        pass

    def __set__(self, instance, value):
        pass


class Receiver:
    frequency_mhz = Bounded(minimum=0.1, maximum=30.0)
    gain_db = Bounded(minimum=-20.0, maximum=60.0)

    def __init__(self, frequency_mhz, gain_db):
        self.frequency_mhz = frequency_mhz
        self.gain_db = gain_db
