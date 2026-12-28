// What a "Files & media" cell accepts (lib/file-cells.ts). Apart from it, so
// that reading cells, as the viewers on every page do, needs no zod (#4).
import { z } from "zod";
import { fileIdOf } from "./file-cells";

export const fileRefSchema = z
  .string()
  .max(2000)
  .refine(
    (value) => !!fileIdOf(value) || /^https?:\/\/[^\s]+$/i.test(value),
    "Bitte eine hochgeladene Datei oder einen http(s)-Link verwenden.",
  );
