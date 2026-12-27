/**
 * Facts the legal pages need that only the business running PropertyOS can supply.
 * Anything left empty is shown on the page as missing, so it can't be overlooked.
 * Company name, number, address and ICO number come from environment variables.
 */
export const LEGAL = {
  /** Date the wording was last changed, as shown on the pages. */
  updated: "2026-12-26",
  /** Companies that handle personal data for you, for example hosting, file storage, email and payments. */
  processors: [] as { name: string; purpose: string; where: string }[],
  /** How long database and file backups are kept. */
  backupDays: undefined as number | undefined,
  /** The courts and law that apply, for example "England and Wales". */
  law: undefined as string | undefined,
};
