import { QuizSchema } from "../../schemas/quiz";

export const shipmentArrivedTwiceQuiz = QuizSchema.parse({
  id: "quiz-shipment-arrived-twice",
  title: "Depot Clerk's Knowledge Check",
  description: "Acknowledgments, redelivery, idempotency keys, transactions and testing the crash window.",
  passingScore: 75,
  questions: [
    {
      id: "ack-timing",
      type: "single-choice",
      prompt: "A worker acknowledges each message after committing its effect. It crashes between the commit and the ack. What happens next?",
      options: [
        { id: "a", text: "The message is lost" },
        { id: "b", text: "The broker redelivers the message, and the effect may be applied again" },
        { id: "c", text: "The broker detects that the effect was committed and deletes the message" },
      ],
      correctAnswer: "b",
      explanation:
        "Without an acknowledgment, the broker assumes the message wasn't processed and redelivers it. The broker can't see the worker's database. Acknowledging after processing is at-least-once delivery: nothing is lost, duplicates are possible.",
      points: 10,
    },
    {
      id: "idempotency-key",
      type: "single-choice",
      prompt: "Which value makes a good idempotency key for a shipment message?",
      options: [
        { id: "a", text: "The shipment id the producer assigned when the shipment was created" },
        { id: "b", text: "A random id the worker generates when the message arrives" },
        { id: "c", text: "The combination of outpost and crate count" },
      ],
      correctAnswer: "a",
      explanation:
        "The key must be the same on every delivery of one event and different for different events. A worker-generated id changes on redelivery, and two genuine shipments can have the same outpost and count.",
      points: 10,
    },
    {
      id: "same-transaction",
      type: "single-choice",
      prompt: "A handler commits the processed-event row in one transaction and the stock update in a second transaction. What can go wrong?",
      options: [
        { id: "a", text: "Nothing, as long as both transactions commit eventually" },
        { id: "b", text: "A crash between them either loses the shipment or applies it twice, depending on which commits first" },
        { id: "c", text: "The database rejects the second transaction" },
      ],
      correctAnswer: "b",
      explanation:
        "Key first, then crash: the redelivery is skipped and the shipment never applies. Effect first, then crash: the redelivery applies it again. Only a single transaction makes the key and the effect all-or-nothing.",
      points: 10,
    },
    {
      id: "check-then-insert",
      type: "single-choice",
      prompt: "Two workers receive the same message at the same moment. Each runs SELECT on processed_events, finds nothing, then applies the effect. What prevents a double effect?",
      options: [
        { id: "a", text: "Nothing in this design. A uniqueness constraint on the event id, used to decide, is what prevents it" },
        { id: "b", text: "The SELECT, because the second worker will see the first worker's row" },
        { id: "c", text: "The broker, because it never delivers one message to two workers" },
      ],
      correctAnswer: "a",
      explanation:
        "Both SELECTs can run before either insert, the same read-then-write race as The Missing Supply Crate. Inserting the key under a primary key or unique constraint makes the database pick exactly one winner. Brokers can deliver one message to two workers, for example after a timeout.",
      points: 10,
    },
    {
      id: "exactly-once-claim",
      type: "true-false",
      prompt: "With an idempotent handler that commits the event id and the stock update in one transaction, an email the handler sends after committing is also guaranteed to be sent exactly once.",
      correctAnswer: false,
      explanation:
        "The guarantee covers only what that database transaction commits. The worker can send the email, crash before acknowledging, and send it again on redelivery. Extending the guarantee needs another technique, such as a transactional outbox.",
      points: 10,
    },
    {
      id: "test-atomicity",
      type: "single-choice",
      prompt: "Which test proves that a failed stock update doesn't leave the event id recorded?",
      options: [
        { id: "a", text: "Mock the database and assert that rollback() was called" },
        { id: "b", text: "Against a real database, make the update fail (for example with a CHECK constraint), then check from a second connection that neither row committed" },
        { id: "c", text: "Assert that the handler raised an exception" },
      ],
      correctAnswer: "b",
      explanation:
        "Only a real database shows what actually committed. A mock proves a method was called, not that the database discarded the insert. Reading through a second connection sees committed data only.",
      points: 10,
    },
  ],
});
