import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Different Signals, Different Routes: Runtime Type Dispatch with singledispatch (issue 329). */
export const singleDispatchChallenge = CodingChallengeSchema.parse({
  "id": "challenge-single-dispatch",
  "title": "Different Signals, Different Routes: One Normalizer, Many Types",
  "description": "Build a singledispatch normalizer for raw station fields: one implementation per type, an explicit rule for bool, a loud fallback, and a registry you can inspect.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import math\nfrom decimal import Decimal\nfrom functools import singledispatch\n\n\n@singledispatch\ndef normalize(value):\n    \"\"\"Turn one raw field from a station report into a clean value.\n\n    Implement the base function and register one implementation per type:\n    - str (and its subclasses): the text with surrounding whitespace removed.\n    - bool: raise TypeError. A reading of True is a bug upstream, even though\n      bool is a subclass of int.\n    - int: the same number as a float (7 becomes 7.0).\n    - float: rounded to 2 decimal places; NaN or an infinity raises ValueError.\n    - Decimal: as a float, rounded to 2 places, with the same finiteness rule.\n      Register it with the call form: normalize.register(Decimal, function).\n    - None: None (the station sent no reading).\n    - list or tuple: a list with every item normalized.\n    - anything else: the base function raises TypeError naming the type.\n    \"\"\"\n    raise NotImplementedError\n\n\ndef supported_types() -> set[type]:\n    \"\"\"Every type normalize has an implementation for, except object.\n\n    Read it from normalize's dispatch registry, so a type registered later\n    appears too.\n    \"\"\"\n    raise NotImplementedError\n",
  "instructions": "Make normalize a functools.singledispatch function. str and its subclasses are stripped. bool raises TypeError, with its own registration, even though bool is a subclass of int. int becomes float. float is rounded to 2 places, and NaN or an infinity raises ValueError. Decimal becomes a float rounded to 2 places with the same finiteness rule, registered with the call form normalize.register(Decimal, function). None stays None. A list or tuple becomes a list with every item normalized. Anything else reaches the base function, which raises TypeError naming the type. supported_types() returns every registered type except object, read from normalize.registry so a type registered later shows up too.",
  "expectedFunction": "normalize",
  "hints": [
    "@normalize.register with a type annotation, @normalize.register(list), and normalize.register(Decimal, function) are three ways to register.",
    "Dispatch picks the most specific registered class in the argument type's MRO. bool's MRO includes int, so register bool itself.",
    "normalize.registry maps each registered type to its function; object maps to the base function.",
    "Stack @normalize.register(list) and @normalize.register(tuple) on one function."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "strings",
      "name": "Strings",
      "description": "Text is stripped, and a str subclass uses the str implementation.",
      "visibility": "public",
      "testId": "sd_strings",
      "points": 10
    },
    {
      "id": "numbers",
      "name": "Numbers",
      "description": "int becomes float, float and Decimal are rounded to 2 places, and a float subclass uses the float implementation.",
      "visibility": "public",
      "testId": "sd_numbers",
      "points": 15
    },
    {
      "id": "bool-is-not-an-int",
      "name": "bool is not int",
      "description": "True and False raise TypeError, and bool has its own registered implementation.",
      "visibility": "public",
      "testId": "sd_bool_is_not_an_int",
      "points": 15
    },
    {
      "id": "non-finite-rejected",
      "name": "Finite only",
      "description": "NaN and infinities raise ValueError, as floats and as Decimals.",
      "visibility": "public",
      "testId": "sd_non_finite_rejected",
      "points": 15
    },
    {
      "id": "none-and-sequences",
      "name": "None and sequences",
      "description": "None stays None; lists and tuples, nested ones too, become lists of normalized items.",
      "visibility": "public",
      "testId": "sd_none_and_sequences",
      "points": 15
    },
    {
      "id": "unsupported-types-fail-loudly",
      "name": "Loud fallback",
      "description": "bytes, dict, set, object and complex raise TypeError naming the type.",
      "visibility": "hidden",
      "testId": "sd_unsupported_types_fail_loudly",
      "points": 15
    },
    {
      "id": "registry-is-inspectable",
      "name": "The registry",
      "description": "supported_types() matches the registry, dispatch resolves subclasses and the fallback, and a newly registered type appears.",
      "visibility": "hidden",
      "testId": "sd_registry_is_inspectable",
      "points": 15
    }
  ],
  "tags": [
    "functools",
    "singledispatch",
    "testing"
  ]
});
