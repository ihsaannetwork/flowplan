import { z } from "zod";
import { MOTION_PREFS } from "./motion-pref";

// Apart from ./motion-pref, so the screens that only apply the motion setting
// do not load the schema library.
export const motionPrefSchema = z.enum(MOTION_PREFS);
