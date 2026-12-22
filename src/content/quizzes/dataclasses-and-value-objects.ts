import { QuizSchema } from "../../schemas/quiz";

/** Issue 338: one question moved from the Service Boundaries quiz, five added. */
export const dataclassesAndValueObjectsQuiz = QuizSchema.parse({
  id: "quiz-dataclasses-and-value-objects",
  title: "Dataclasses and Value Objects Knowledge Check",
  description:
    "Six questions on generated methods, frozen and slotted classes, shallow immutability, defaults, validation and replace.",
  passingScore: 75,
  questions: [
    {
      id: "dataclass-validation",
      type: "single-choice",
      prompt:
        "`RadioObservation(frequency_mhz=\"fast\", signal_db=None, receiver=42)` is created from a frozen, slotted dataclass with no __post_init__. What happens?",
      options: [
        { id: "a", text: "TypeError, because the field types do not match" },
        { id: "b", text: "FrozenInstanceError" },
        { id: "c", text: "It is created; dataclasses do not validate types at runtime" },
      ],
      correctAnswer: "c",
      explanation:
        "Annotations are not enforced. Validate external payloads with Pydantic and enforce domain invariants in __post_init__.",
    },
    {
      id: "dataclass-hash",
      type: "single-choice",
      prompt: "Why can't instances of a plain `@dataclass` (not frozen) be used as dict keys?",
      options: [
        { id: "a", text: "Dataclasses never support hashing" },
        {
          id: "b",
          text: "They compare by value and can change, so the dataclass sets __hash__ to None",
        },
        { id: "c", text: "Only slotted classes can be hashed" },
      ],
      correctAnswer: "b",
      explanation:
        "A key whose value changes would be lost in the dict. frozen=True makes the fields fixed and generates __hash__.",
    },
    {
      id: "dataclass-shallow",
      type: "single-choice",
      prompt:
        "A frozen dataclass has a field `readings: list[float]`. What does `batch.readings.append(99.0)` do?",
      options: [
        { id: "a", text: "Raises FrozenInstanceError" },
        { id: "b", text: "Appends to the list: frozen blocks assignment, not mutation of the list" },
        { id: "c", text: "Returns a new frozen batch with the extra reading" },
      ],
      correctAnswer: "b",
      explanation:
        "Immutability is shallow. Use a tuple for fields that must not change.",
    },
    {
      id: "dataclass-default-factory",
      type: "single-choice",
      prompt: "How should a dataclass give every instance its own empty list of notes?",
      options: [
        { id: "a", text: "notes: list[str] = []" },
        { id: "b", text: "notes: list[str] = field(default_factory=list)" },
        { id: "c", text: "notes: list[str] = list" },
      ],
      correctAnswer: "b",
      explanation:
        "default_factory calls list() for each instance. A [] default is refused by dataclasses, because one list would be shared by all instances.",
    },
    {
      id: "dataclass-replace",
      type: "true-false",
      prompt:
        "`dataclasses.replace(reading, signal_db=999)` builds the new instance through __init__, so __post_init__ validates it.",
      correctAnswer: true,
      explanation:
        "replace copies the other fields and calls the class, so invariants checked in __post_init__ apply to the new value. The original is unchanged.",
    },
    {
      id: "dataclass-value-entity",
      type: "multiple-choice",
      prompt: "Which statements about value objects and entities are true?",
      options: [
        { id: "a", text: "Two value objects with equal fields are interchangeable" },
        { id: "b", text: "An entity keeps its identity while its values change, so it compares by id" },
        { id: "c", text: "A value object should be changed in place when a correction arrives" },
        { id: "d", text: "An untrusted JSON payload should be passed straight into business logic as a dataclass" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Value objects compare by value and are replaced, not changed. Entities compare by identity. Validate payloads first, then build domain values from them.",
    },
  ],
});
