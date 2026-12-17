import type { Lab } from "../../schemas/lab";

/**
 * The lab workspace's modes (7.4 DESIGN-FREEZE 3; WORKSPACE.md): Guided is
 * the lesson's existing step-by-step simulation, Experimental appears only
 * for a registered lab, and the Incident Drill only for The Silent Outpost.
 * A lesson shows only the modes it has, never an empty one.
 */
export type LabModeId = "guided" | "experimental" | "incident";

export type LabMode = { id: LabModeId; label: string; path: string };

/** The one Incident Drill (DESIGN-FREEZE 20). */
export const INCIDENT_MODEL_ID = "silent-outpost";

export function labModes(lessonPath: string, hasGuided: boolean, lab: Lab | undefined): LabMode[] {
  const modes: LabMode[] = [];
  if (hasGuided) modes.push({ id: "guided", label: "Guided", path: `${lessonPath}/simulation` });
  if (lab) {
    // The Silent Outpost's lab is the drill itself, so it takes that mode's name.
    modes.push(
      lab.model.id === INCIDENT_MODEL_ID
        ? { id: "incident", label: "Incident Drill", path: `${lessonPath}/lab` }
        : { id: "experimental", label: "Experimental", path: `${lessonPath}/lab` },
    );
  }
  return modes;
}
