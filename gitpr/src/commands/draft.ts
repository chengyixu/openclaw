import { create } from "./create";

interface DraftOptions {
  title?: string;
  body?: string;
  base?: string;
  reviewer?: string;
  label?: string;
}

export function draft(options: DraftOptions = {}): void {
  create({ ...options, draft: true });
}
