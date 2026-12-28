import { z } from "zod";

// Apart from ./task-done-sound, so the screens that only play the sound do not
// load the schema library.
export const taskDoneSoundSchema = z.boolean();
