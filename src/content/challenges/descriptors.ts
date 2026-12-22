import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Gatekeeper: Reusable Attribute Validation with Python Descriptors (issue 329). */
export const descriptorsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-descriptors",
  "title": "The Gatekeeper: A Reusable Bounded Field",
  "description": "Write one data descriptor that validates every assignment to a numeric field, stores values per instance, and keeps the old value when a new one is rejected.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import math\n\n\nclass Bounded:\n    \"\"\"A reusable numeric field: Bounded(minimum=None, maximum=None).\n\n    The contract, for every assignment (in __init__ and any time after):\n    - The value must be an int or a float. A bool, str, None or anything else\n      raises TypeError.\n    - It must be finite: NaN or an infinity raises ValueError.\n    - It must be within [minimum, maximum], inclusive; a bound of None means\n      no limit on that side. Outside raises ValueError, and the message names\n      the attribute (for example \"gain_db\").\n    - It is stored as a float, separately for each instance.\n    - A rejected assignment leaves the previous value in place.\n\n    Reading the attribute on the class returns the descriptor itself. Reading\n    it on an instance that was never assigned raises AttributeError.\n    \"\"\"\n\n    def __init__(self, minimum=None, maximum=None):\n        self.minimum = minimum\n        self.maximum = maximum\n\n    def __set_name__(self, owner, name):\n        pass\n\n    def __get__(self, instance, owner=None):\n        pass\n\n    def __set__(self, instance, value):\n        pass\n\n\nclass Receiver:\n    frequency_mhz = Bounded(minimum=0.1, maximum=30.0)\n    gain_db = Bounded(minimum=-20.0, maximum=60.0)\n\n    def __init__(self, frequency_mhz, gain_db):\n        self.frequency_mhz = frequency_mhz\n        self.gain_db = gain_db\n",
  "instructions": "Implement Bounded(minimum=None, maximum=None) as a data descriptor and use it for Receiver.frequency_mhz (0.1 to 30.0) and Receiver.gain_db (-20.0 to 60.0). Every assignment, in __init__ and later, must be an int or float and not a bool (otherwise TypeError), finite (otherwise ValueError), and within the inclusive bounds, where None means no limit (otherwise ValueError naming the attribute). Store the value as a float, separately for each instance. A rejected assignment keeps the previous value. Reading the attribute on the class returns the descriptor; reading it on an instance that was never assigned raises AttributeError. Learn the attribute's name in __set_name__, so the same class works on any field of any class.",
  "expectedFunction": "Bounded",
  "hints": [
    "__set_name__(self, owner, name) runs when the class body is created: keep name for messages and storage.",
    "Store per instance, in instance.__dict__[self.name]. Storing on self shares one value across every instance.",
    "Validate everything before storing anything, so a rejected value leaves the old one in place.",
    "__get__(self, instance, owner) gets instance None when read on the class: return self."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "valid-values-stored-as-floats",
      "name": "Stored as floats",
      "description": "Valid ints and floats are accepted and read back as floats.",
      "visibility": "public",
      "testId": "ds_valid_values_stored_as_floats",
      "points": 10
    },
    {
      "id": "rejects-wrong-types",
      "name": "Numbers only",
      "description": "bool, str, None, Decimal and list raise TypeError, at construction and on later assignment.",
      "visibility": "public",
      "testId": "ds_rejects_wrong_types",
      "points": 15
    },
    {
      "id": "rejects-non-finite",
      "name": "Finite only",
      "description": "NaN and infinities raise ValueError.",
      "visibility": "public",
      "testId": "ds_rejects_non_finite",
      "points": 10
    },
    {
      "id": "bounds-are-inclusive-and-named",
      "name": "Inclusive, named bounds",
      "description": "Values at the bounds are accepted; values beyond them raise ValueError naming the attribute.",
      "visibility": "public",
      "testId": "ds_bounds_are_inclusive_and_named",
      "points": 15
    },
    {
      "id": "later-assignments-are-validated",
      "name": "Every assignment",
      "description": "Assignments after __init__ are validated, and each rejected one keeps the previous value.",
      "visibility": "public",
      "testId": "ds_later_assignments_are_validated",
      "points": 15
    },
    {
      "id": "each-instance-has-its-own-value",
      "name": "Per-instance storage",
      "description": "Two receivers keep their own values.",
      "visibility": "hidden",
      "testId": "ds_each_instance_has_its_own_value",
      "points": 15
    },
    {
      "id": "descriptor-protocol",
      "name": "The protocol",
      "description": "On the class the attribute is the descriptor, it defines __set__, and an unassigned attribute raises AttributeError.",
      "visibility": "hidden",
      "testId": "ds_descriptor_protocol",
      "points": 10
    },
    {
      "id": "reusable-on-another-class",
      "name": "Reusable",
      "description": "Bounded works on another class, with an open upper bound and its own field names.",
      "visibility": "hidden",
      "testId": "ds_reusable_on_another_class",
      "points": 10
    }
  ],
  "tags": [
    "descriptors",
    "validation",
    "testing"
  ]
});
