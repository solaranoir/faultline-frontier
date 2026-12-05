import { QuizSchema } from "../../schemas/quiz";

export const overloadedOutpostQuiz = QuizSchema.parse({
  id: "quiz-overloaded-outpost-01",
  title: "Overload Knowledge Check",
  description:
    "Seven questions on batch outcomes, lag, ordering, admission control, and worker pools.",
  passingScore: 80,
  questions: [
    {
      id: "lag",
      type: "single-choice",
      prompt:
        "Each message takes 10 ms to process, but 1,000 arrive per second and 800 are processed. Which metric shows the problem?",
      options: [
        { id: "a", text: "Processing latency" },
        { id: "b", text: "Consumer lag and queue age" },
        { id: "c", text: "CPU usage" },
      ],
      correctAnswer: "b",
      explanation: "Latency per message is fine; the backlog grows by 200 a second and the data gets older.",
    },
    {
      id: "batch",
      type: "multiple-choice",
      prompt: "A batch API allows partial success. Which belong in its response or behavior?",
      options: [
        { id: "a", text: "An outcome for every rejected record, with its index or ID" },
        { id: "b", text: "A single success flag for the whole batch" },
        { id: "c", text: "Retrying the same batch does not store accepted records twice" },
        { id: "d", text: "Counts of accepted and rejected records" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation: "Clients need to know exactly which records to fix, and that a retry is safe.",
    },
    {
      id: "status",
      type: "single-choice",
      prompt:
        "The grading queue is full, but the client submitting has used only one of its ten allowed submissions. Which response fits?",
      options: [
        { id: "a", text: "429 Too Many Requests" },
        { id: "b", text: "503 Service Unavailable with Retry-After" },
        { id: "c", text: "202 Accepted, and drop the job later" },
      ],
      correctAnswer: "b",
      explanation: "429 is for a client over its quota; this is the service being out of capacity.",
    },
    {
      id: "ordering",
      type: "true-false",
      prompt:
        "If event 101 (cancel) is retried after event 102 (renew) succeeded, a sequence check should apply 101 so that no event is lost.",
      correctAnswer: false,
      explanation: "101 is older than the state already applied. Skip it, or block the key until 101 succeeds.",
    },
    {
      id: "as-completed",
      type: "single-choice",
      prompt: "You pass 500 coroutines to asyncio.as_completed(). How many run at once?",
      options: [
        { id: "a", text: "One at a time, in completion order" },
        { id: "b", text: "All 500" },
        { id: "c", text: "As many as the default executor allows" },
      ],
      correctAnswer: "b",
      explanation: "as_completed() orders results, it does not limit concurrency; use a semaphore or a worker pool.",
    },
    {
      id: "pool",
      type: "single-choice",
      prompt:
        "A worker pool's workers call process(item) without catching exceptions. Three items fail. What happens to queue.join()?",
      options: [
        { id: "a", text: "It returns once the other items finish" },
        { id: "b", text: "It may wait forever, because the failed workers are gone" },
        { id: "c", text: "It raises the first exception" },
      ],
      correctAnswer: "b",
      explanation: "Supervise workers: record the failure and keep the worker running, with task_done() in a finally clause.",
    },
    {
      id: "except-star",
      type: "multiple-choice",
      prompt: "Which statements about except* in a batch processor are true?",
      options: [
        { id: "a", text: "It splits an ExceptionGroup by exception type" },
        { id: "b", text: "It tells you which input record caused each exception" },
        { id: "c", text: "Putting the record ID on each exception lets handlers quarantine or retry the right record" },
        { id: "d", text: "It retries the failed operations automatically" },
      ],
      correctAnswers: ["a", "c"],
      explanation: "except* only partitions; record IDs and retries are your job.",
    },
  ],
});
