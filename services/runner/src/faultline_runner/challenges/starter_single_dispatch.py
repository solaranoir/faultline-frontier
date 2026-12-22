import math
from decimal import Decimal
from functools import singledispatch


@singledispatch
def normalize(value):
    """Turn one raw field from a station report into a clean value.

    Implement the base function and register one implementation per type:
    - str (and its subclasses): the text with surrounding whitespace removed.
    - bool: raise TypeError. A reading of True is a bug upstream, even though
      bool is a subclass of int.
    - int: the same number as a float (7 becomes 7.0).
    - float: rounded to 2 decimal places; NaN or an infinity raises ValueError.
    - Decimal: as a float, rounded to 2 places, with the same finiteness rule.
      Register it with the call form: normalize.register(Decimal, function).
    - None: None (the station sent no reading).
    - list or tuple: a list with every item normalized.
    - anything else: the base function raises TypeError naming the type.
    """
    raise NotImplementedError


def supported_types() -> set[type]:
    """Every type normalize has an implementation for, except object.

    Read it from normalize's dispatch registry, so a type registered later
    appears too.
    """
    raise NotImplementedError
