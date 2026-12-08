import type { SyncStatus } from "../../sync/SyncProvider";

/** The sync status line (issue 170): plain, never alarming. */

function ago(iso: string, now: Date): string {
  const minutes = Math.round((now.getTime() - Date.parse(iso)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return `on ${new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
}

export function statusText(status: SyncStatus, now: Date): string {
  switch (status.phase) {
    case "syncing":
      return "Syncing…";
    case "offline":
      return "Offline. Your progress is saved in this browser and will sync when you're back online.";
    case "error":
      return "Couldn't sync just now. Your progress is safe in this browser.";
    case "unrecognised":
      return "The sync server no longer recognises this device's code. The synced copy may have been deleted from another device. Your progress here is safe; sign out of sync to carry on locally.";
    default:
      return status.lastSyncedAt ? `Synced ${ago(status.lastSyncedAt, now)}.` : "Not synced yet.";
  }
}
