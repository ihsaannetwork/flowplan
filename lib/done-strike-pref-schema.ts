import { z } from "zod";

// Apart from ./done-strike-pref, so the screens that only apply the setting do
// not load the schema library.
export const strikeDoneTasksSchema = z.boolean();
