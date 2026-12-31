// A rehearsed failed start (spec/SPEC.md, "Preview builds only"): no flow can make the page fail, so
// "Your music" of a preview build has a row that makes the next two starts do so.

/** Whether this build has the row: only those that GitHub makes for the flows. */
export const canRehearse = (): boolean => process.env.EXPO_PUBLIC_ENVIRONMENT === 'preview';

/** The starts that are still to fail. */
let toFail = 0;
/** Has the player load a new page. None while there is no player. */
let restart: (() => void) | undefined;

export function rehearseFailedStart(): void {
  toFail = 2;
  restart?.();
}

/** The player is told of a rehearsal, until the function given back is called. */
export function onRehearsal(hear: () => void): () => void {
  restart = hear;
  return () => {
    if (restart === hear) restart = undefined;
  };
}

/** Whether the start that is about to happen is to fail. Asked once for each start. */
export function failsAsRehearsed(): boolean {
  if (toFail === 0) return false;
  toFail -= 1;
  return true;
}
