import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { formatCode, lastGroup, newSecret, parseCode } from "../../sync/recovery-code";
import { useSync } from "../../sync/SyncProvider";
import { statusText } from "./sync-copy";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

/**
 * Sync across devices (issue 170): turn on with a recovery code, restore on
 * another device, see status, sign out or delete the synced copy. Plain
 * copy, no alarm: progress in this browser is always safe.
 */

const input =
  "min-h-11 w-full max-w-sm rounded-control border border-ff-border bg-ff-elevated px-3 py-2 font-mono text-control tracking-wider";
const stepHeading = "font-display text-card font-bold text-ff-heading";

/** Moves focus to a heading when it appears, for steps that replace the panel's content. */
function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

type Step = "intro" | "new-code" | "restore";

function Off() {
  const sync = useSync();
  const [step, setStep] = useState<Step>("intro");
  if (step === "new-code") return <NewCode onCancel={() => setStep("intro")} />;
  if (step === "restore") return <Restore onCancel={() => setStep("intro")} />;
  return (
    <>
      <p>
        Your progress is saved in this browser. Turn on sync to keep a copy on the Faultline Frontier server and carry it
        to your other devices. There's no account or email: you get a recovery code instead.
      </p>
      <p className="text-caption text-ff-muted">
        Synced: attempts, results, lab runs, finished lessons and bounty history. Never your code.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setStep("new-code")} disabled={!sync.available}>
          Turn on sync
        </Button>
        <Button variant="secondary" onClick={() => setStep("restore")}>
          Use a code from another device
        </Button>
      </div>
    </>
  );
}

function NewCode({ onCancel }: { onCancel: () => void }) {
  const sync = useSync();
  const [secret] = useState(() => newSecret());
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const confirmId = useId();
  const code = formatCode(secret);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (typed.trim().toUpperCase() !== lastGroup(secret)) {
      setProblem(`That doesn't match. Type the last group of your code: the ${lastGroup(secret).length} characters after the last dash.`);
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      await sync.turnOn(secret);
    } catch {
      setProblem("Couldn't reach the sync server. Your progress is safe in this browser. Try again in a moment.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h3 ref={heading} tabIndex={-1} className={stepHeading}>
        Your recovery code
      </h3>
      <p
        className="break-all rounded-control border border-ff-accent bg-ff-code-surface p-4 font-mono text-card tracking-wider text-ff-code-text"
        aria-label={`Recovery code: ${code.split("").join(" ")}`}
      >
        {code}
      </p>
      <p>
        Save it somewhere safe, such as a password manager. You'll need it to see your history on another device, and if
        it's lost it can't be recovered. Anyone with the code can see your synced history.
      </p>
      <Button
        variant="secondary"
        icon="copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        Copy code
      </Button>
      <p role="status" className="text-caption">
        {copied ? "Copied." : ""}
      </p>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <label htmlFor={confirmId} className="block font-semibold">
          To confirm you've saved it, type the last group ({lastGroup(secret).length} characters)
        </label>
        <input
          id={confirmId}
          className={input}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${confirmId}-problem` : undefined}
        />
        <p id={`${confirmId}-problem`} role="alert" className="text-ff-heading">
          {problem}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? "Turning on…" : "I've saved it: turn on sync"}
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

function Restore({ onCancel }: { onCancel: () => void }) {
  const sync = useSync();
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const codeId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const secret = parseCode(typed);
    if (!secret) {
      setProblem("That isn't a recovery code. Codes have 26 letters and digits, in groups separated by dashes.");
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      if ((await sync.restore(secret)) === "unknown-code") {
        setProblem("That code doesn't match any synced history. Check it and try again.");
        setBusy(false);
      }
    } catch {
      setProblem("Couldn't reach the sync server. Try again in a moment.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <h3 ref={heading} tabIndex={-1} className={stepHeading}>
        Use a code from another device
      </h3>
      <p>History from the code is added to what's already in this browser. Nothing here is replaced.</p>
      <label htmlFor={codeId} className="block font-semibold">
        Recovery code
      </label>
      <input
        id={codeId}
        className={input}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${codeId}-problem` : undefined}
      />
      <p id={`${codeId}-problem`} role="alert" className="text-ff-heading">
        {problem}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? "Checking…" : "Restore my history"}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type Confirming = null | "sign-out" | "delete";

function On({ now }: { now: () => Date }) {
  const sync = useSync();
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const signOutTrigger = useRef<HTMLButtonElement>(null);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  const { status } = sync;

  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);

  const cancel = () => {
    (confirming === "delete" ? deleteTrigger : signOutTrigger).current?.focus();
    setConfirming(null);
  };

  return (
    <>
      <p role="status" className="font-semibold">
        {statusText(status, now())}
      </p>
      {status.skipped > 0 && (
        <p className="text-caption text-ff-muted">
          {status.skipped} synced {status.skipped === 1 ? "record was" : "records were"} from a newer version of the app
          and {status.skipped === 1 ? "wasn't" : "weren't"} added here.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          icon="reset"
          onClick={() => void sync.syncNow()}
          disabled={status.phase === "syncing"}
        >
          {status.phase === "error" || status.phase === "offline" ? "Try again" : "Sync now"}
        </Button>
        <Button
          ref={signOutTrigger}
          variant="secondary"
          aria-expanded={confirming === "sign-out"}
          aria-controls="sync-confirm"
          onClick={() => setConfirming("sign-out")}
        >
          Sign out of this device…
        </Button>
        <Button
          ref={deleteTrigger}
          variant="secondary"
          aria-expanded={confirming === "delete"}
          aria-controls="sync-confirm"
          onClick={() => setConfirming("delete")}
        >
          Delete my synced data…
        </Button>
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Show my recovery code</summary>
        <p className="mt-2 break-all rounded-control bg-ff-code-surface p-3 font-mono text-card tracking-wider text-ff-code-text">
          {sync.secret ? formatCode(sync.secret) : ""}
        </p>
      </details>

      {confirming === "sign-out" && (
        <Panel id="sync-confirm" tone="elevated" className="space-y-3 border-l-4 border-l-ff-warning">
          <h3 ref={confirmHeading} tabIndex={-1} className={stepHeading}>
            Sign out of sync on this device?
          </h3>
          <p>
            This device stops syncing. Your synced copy stays on the server, and your recovery code still works. Choose
            what happens to the progress in this browser.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => sync.signOut(false)}>Sign out, keep progress here</Button>
            <Button variant="secondary" onClick={() => sync.signOut(true)}>
              Sign out and clear this browser
            </Button>
            <Button variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </Panel>
      )}
      {confirming === "delete" && (
        <Panel id="sync-confirm" tone="elevated" className="space-y-3 border-l-4 border-l-ff-danger">
          <h3 ref={confirmHeading} tabIndex={-1} className={stepHeading}>
            Delete your synced data from the server?
          </h3>
          <p>
            This permanently deletes the server's copy of your history and turns sync off here. Progress in this browser
            stays. Other devices using this code will stop syncing. It can't be undone.
          </p>
          <p role="alert" className="text-ff-heading">
            {problem}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setProblem("");
                try {
                  await sync.deleteSynced();
                } catch {
                  setProblem("Couldn't reach the sync server, so nothing was deleted. Try again in a moment.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete synced data
            </Button>
            <Button variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </Panel>
      )}
    </>
  );
}

export function SyncPanel({ now = () => new Date() }: { now?: () => Date }) {
  const sync = useSync();
  if (!sync.available) return null;
  return (
    <Panel as="section" aria-labelledby="sync-heading" className="space-y-4">
      <h2 id="sync-heading" className="font-display text-section font-bold text-ff-heading">
        Sync across devices
      </h2>
      {sync.status.phase === "off" ? <Off /> : <On now={now} />}
    </Panel>
  );
}
