import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { formatCode, lastGroup, newSecret, parseCode } from "../../sync/recovery-code";
import { useSync } from "../../sync/SyncProvider";
import { statusText } from "./sync-copy";

/**
 * Sync across devices (#170): turn on with a recovery code, restore on
 * another device, see status, sign out or delete the synced copy. Plain
 * copy, no alarm: progress in this browser is always safe.
 */

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frontier-amber";
const primaryButton = `inline-flex min-h-11 items-center justify-center rounded-lg bg-frontier-amber px-4 py-2 font-semibold text-black hover:bg-amber-300 disabled:opacity-60 ${focusRing}`;
const secondaryButton = `inline-flex min-h-11 items-center justify-center rounded-lg border border-white/20 px-4 py-2 font-semibold hover:border-frontier-amber disabled:opacity-60 ${focusRing}`;
const panel = "space-y-4 rounded-xl border border-white/10 bg-frontier-panel p-5";
const input = `min-h-11 w-full max-w-sm rounded-lg border border-white/30 bg-black/30 px-3 font-mono tracking-wider ${focusRing}`;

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
      <p className="text-sm text-frontier-text/80">
        Synced: attempts, results, lab runs, finished lessons and bounty history. Never your code.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={primaryButton} onClick={() => setStep("new-code")} disabled={!sync.available}>
          Turn on sync
        </button>
        <button type="button" className={secondaryButton} onClick={() => setStep("restore")}>
          Use a code from another device
        </button>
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
      <h3 ref={heading} tabIndex={-1} className={`text-lg font-semibold ${focusRing}`}>
        Your recovery code
      </h3>
      <p
        className="break-all rounded-lg border border-frontier-amber/60 bg-black/30 p-4 font-mono text-xl tracking-wider"
        aria-label={`Recovery code: ${code.split("").join(" ")}`}
      >
        {code}
      </p>
      <p>
        Save it somewhere safe, such as a password manager. You'll need it to see your history on another device, and if
        it's lost it can't be recovered. Anyone with the code can see your synced history.
      </p>
      <button
        type="button"
        className={secondaryButton}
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
      </button>
      <p role="status" className="text-sm">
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
        <p id={`${confirmId}-problem`} role="alert" className="text-frontier-amber">
          {problem}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Turning on…" : "I've saved it: turn on sync"}
          </button>
          <button type="button" className={secondaryButton} onClick={onCancel}>
            Cancel
          </button>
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
      <h3 ref={heading} tabIndex={-1} className={`text-lg font-semibold ${focusRing}`}>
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
      <p id={`${codeId}-problem`} role="alert" className="text-frontier-amber">
        {problem}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={busy}>
          {busy ? "Checking…" : "Restore my history"}
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          Cancel
        </button>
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
        <p className="text-sm text-frontier-text/80">
          {status.skipped} synced {status.skipped === 1 ? "record was" : "records were"} from a newer version of the app
          and {status.skipped === 1 ? "wasn't" : "weren't"} added here.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={secondaryButton} onClick={() => void sync.syncNow()} disabled={status.phase === "syncing"}>
          {status.phase === "error" || status.phase === "offline" ? "Try again" : "Sync now"}
        </button>
        <button
          ref={signOutTrigger}
          type="button"
          className={secondaryButton}
          aria-expanded={confirming === "sign-out"}
          aria-controls="sync-confirm"
          onClick={() => setConfirming("sign-out")}
        >
          Sign out of this device…
        </button>
        <button
          ref={deleteTrigger}
          type="button"
          className={secondaryButton}
          aria-expanded={confirming === "delete"}
          aria-controls="sync-confirm"
          onClick={() => setConfirming("delete")}
        >
          Delete my synced data…
        </button>
      </div>
      <details>
        <summary className={`min-h-11 cursor-pointer py-2 font-semibold ${focusRing}`}>Show my recovery code</summary>
        <p className="mt-2 break-all font-mono text-lg tracking-wider">{sync.secret ? formatCode(sync.secret) : ""}</p>
      </details>

      {confirming === "sign-out" && (
        <div id="sync-confirm" className="space-y-3 rounded-lg border border-frontier-amber/60 p-4">
          <h3 ref={confirmHeading} tabIndex={-1} className={`text-lg font-semibold ${focusRing}`}>
            Sign out of sync on this device?
          </h3>
          <p>
            This device stops syncing. Your synced copy stays on the server, and your recovery code still works. Choose
            what happens to the progress in this browser.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={primaryButton} onClick={() => sync.signOut(false)}>
              Sign out, keep progress here
            </button>
            <button type="button" className={secondaryButton} onClick={() => sync.signOut(true)}>
              Sign out and clear this browser
            </button>
            <button type="button" className={secondaryButton} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {confirming === "delete" && (
        <div id="sync-confirm" className="space-y-3 rounded-lg border border-frontier-amber/60 p-4">
          <h3 ref={confirmHeading} tabIndex={-1} className={`text-lg font-semibold ${focusRing}`}>
            Delete your synced data from the server?
          </h3>
          <p>
            This permanently deletes the server's copy of your history and turns sync off here. Progress in this browser
            stays. Other devices using this code will stop syncing. It can't be undone.
          </p>
          <p role="alert" className="text-frontier-amber">
            {problem}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={primaryButton}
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
            </button>
            <button type="button" className={secondaryButton} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function SyncPanel({ now = () => new Date() }: { now?: () => Date }) {
  const sync = useSync();
  if (!sync.available) return null;
  return (
    <section aria-labelledby="sync-heading" className={panel}>
      <h2 id="sync-heading" className="text-2xl font-bold">
        Sync across devices
      </h2>
      {sync.status.phase === "off" ? <Off /> : <On now={now} />}
    </section>
  );
}
