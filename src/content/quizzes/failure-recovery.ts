import { QuizSchema } from "../../schemas/quiz";
export const failureRecoveryQuiz = QuizSchema.parse({
  "id": "quiz-failure-recovery-01",
  "title": "Failure Recovery Knowledge Check",
  "description": "Six questions on distributed failure modes and intermediate Python.",
  "passingScore": 80,
  "questions": [
    {
      "id": "race",
      "type": "single-choice",
      "prompt": "Why does inventory end at 9 instead of 8?",
      "options": [
        {
          "id": "a",
          "text": "A cache miss"
        },
        {
          "id": "b",
          "text": "A lost update from concurrent read-modify-write"
        },
        {
          "id": "c",
          "text": "A timeout"
        }
      ],
      "correctAnswer": "b",
      "explanation": "Both requests write based on stale shared state.",
      "points": 10
    },
    {
      "id": "jitter",
      "type": "single-choice",
      "prompt": "Why add jitter to backoff?",
      "options": [
        {
          "id": "a",
          "text": "To synchronize retries"
        },
        {
          "id": "b",
          "text": "To spread retry spikes"
        },
        {
          "id": "c",
          "text": "To guarantee success"
        }
      ],
      "correctAnswer": "b",
      "explanation": "Randomized delays prevent clients from retrying together.",
      "points": 10
    },
    {
      "id": "idempotency",
      "type": "single-choice",
      "prompt": "How can duplicate event delivery avoid duplicate payment effects?",
      "options": [
        {
          "id": "a",
          "text": "Atomic idempotency key and business update"
        },
        {
          "id": "b",
          "text": "Longer delays"
        },
        {
          "id": "c",
          "text": "A larger queue"
        }
      ],
      "correctAnswer": "a",
      "explanation": "The deduplication record must commit atomically with the effect.",
      "points": 10
    },
    {
      "id": "taskgroup",
      "type": "single-choice",
      "prompt": "What happens when a TaskGroup child raises an unhandled ConnectionError?",
      "options": [
        {
          "id": "a",
          "text": "All tasks complete normally"
        },
        {
          "id": "b",
          "text": "Unfinished siblings are cancelled"
        },
        {
          "id": "c",
          "text": "The error is ignored"
        }
      ],
      "correctAnswer": "b",
      "explanation": "TaskGroup cancels unfinished siblings and propagates an exception group.",
      "points": 10
    },
    {
      "id": "cache",
      "type": "single-choice",
      "prompt": "What should be cached with lru_cache?",
      "options": [
        {
          "id": "a",
          "text": "Live account balances"
        },
        {
          "id": "b",
          "text": "Deterministic calculations"
        },
        {
          "id": "c",
          "text": "Live health-check results"
        }
      ],
      "correctAnswer": "b",
      "explanation": "Memoization is appropriate for stable inputs and deterministic results.",
      "points": 10
    },
    {
      "id": "protocol",
      "type": "single-choice",
      "prompt": "What does typing.Protocol provide?",
      "options": [
        {
          "id": "a",
          "text": "Structural interface compatibility"
        },
        {
          "id": "b",
          "text": "Network retries"
        },
        {
          "id": "c",
          "text": "Runtime validation of all objects"
        }
      ],
      "correctAnswer": "a",
      "explanation": "Matching methods satisfy a Protocol without explicit inheritance.",
      "points": 10
    }
  ]
});
