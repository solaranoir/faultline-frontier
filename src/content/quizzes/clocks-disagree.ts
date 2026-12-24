import { QuizSchema } from "../../schemas/quiz";

/** When Clocks Disagree: Wall, Monotonic, and Logical Time (issue 337). */
export const clocksDisagreeQuiz = QuizSchema.parse({
  id: "quiz-clocks-disagree",
  title: "When Clocks Disagree Knowledge Check",
  description:
    "Six questions on wall and monotonic clocks, skew, Lamport and vector clocks, and testing deadlines.",
  passingScore: 80,
  questions: [
    {
      id: "monotonic",
      type: "single-choice",
      prompt:
        "Which clock should a request handler use to enforce a 2-second local deadline?",
      options: [
        { id: "a", text: "time.time()" },
        { id: "b", text: "time.monotonic()" },
        { id: "c", text: "datetime.now(timezone.utc)" },
      ],
      correctAnswer: "b",
      explanation:
        "The monotonic clock never jumps backwards when NTP adjusts wall time. Use wall time only to record when things happened.",
    },
    {
      id: "causality",
      type: "single-choice",
      prompt:
        "Service B's response is stamped 50 ms earlier than service A's request. What is the most likely explanation?",
      options: [
        { id: "a", text: "B processed the request before it was sent" },
        { id: "b", text: "The two servers' clocks are skewed" },
        { id: "c", text: "The network reordered the packets" },
      ],
      correctAnswer: "b",
      explanation:
        "Wall clocks on different machines disagree by more than many request gaps. Carry a logical clock on messages to order connected events.",
    },
    {
      id: "lamport-converse",
      type: "true-false",
      prompt:
        "If event x has a smaller Lamport time than event y, then x happened before y.",
      correctAnswer: false,
      explanation:
        "Happened-before implies a smaller Lamport time, not the reverse. Two events in processes that never exchanged a message still get ordered numbers.",
    },
    {
      id: "vector",
      type: "single-choice",
      prompt:
        "Stamps {A: 2, B: 0} and {A: 1, B: 1}. How are the events related?",
      options: [
        { id: "a", text: "The first happened before the second" },
        { id: "b", text: "The second happened before the first" },
        { id: "c", text: "They are concurrent" },
      ],
      correctAnswer: "c",
      explanation:
        "Neither vector is at most the other in every entry, so no message chain connects them.",
    },
    {
      id: "cross-machine",
      type: "multiple-choice",
      prompt:
        "Which comparisons are sound?",
      options: [
        { id: "a", text: "Two time.monotonic() readings taken in the same process" },
        { id: "b", text: "A time.monotonic() reading from server A against one from server B" },
        { id: "c", text: "Lamport times of a message's send and its receipt" },
        { id: "d", text: "Wall timestamps from two servers 3 ms apart, to decide which came first" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "Monotonic readings are comparable only on the machine and boot that made them. Wall clocks differ by more than a few milliseconds.",
    },
    {
      id: "deadline-test",
      type: "single-choice",
      prompt:
        "Which test can tell a monotonic deadline from one computed with the wall clock?",
      options: [
        { id: "a", text: "Advance a fake that moves both clocks together by 2 seconds" },
        { id: "b", text: "Step the fake wall clock back an hour while the monotonic clock advances 2 seconds" },
        { id: "c", text: "Sleep for 2 real seconds" },
      ],
      correctAnswer: "b",
      explanation:
        "Only moving the clocks independently separates them: when both move together, both deadlines expire on time.",
    },
  ],
});
