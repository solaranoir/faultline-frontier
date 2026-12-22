from dataclasses import dataclass


@dataclass
class SignalReading:
    """A value object: equal when every field is equal, and never changed in place.

    - Make it frozen and slotted.
    - Validate in __post_init__ and raise ValueError for:
      frequency_mhz not a number above 0; signal_db not a number from -200
      to 50; receiver not a non-empty string; tags given as a single string.
      A bool is not a number.
    - Normalize: store frequency_mhz and signal_db as float, receiver
      stripped and uppercased, and tags (any iterable of strings) as a tuple.
    """

    frequency_mhz: float
    signal_db: float
    receiver: str
    tags: tuple[str, ...] = ()


def with_signal(reading: SignalReading, signal_db: float) -> SignalReading:
    """A new reading with signal_db replaced and every other field kept.

    The new value is validated like any other; the original is unchanged.
    """
    pass


@dataclass
class ObservationRecord:
    """A persisted entity: the same record when the id is the same.

    - Compare and hash by id only.
    - history starts empty and is never shared between records.
    """

    id: int
    reading: SignalReading
    version: int = 1
    history: list[SignalReading] | None = None


def apply_correction(record: ObservationRecord, signal_db: float) -> None:
    """Correct the record's signal in place.

    Append the old reading to history, store the corrected reading, and add
    1 to version. An invalid signal_db raises ValueError and changes nothing.
    """
    pass
