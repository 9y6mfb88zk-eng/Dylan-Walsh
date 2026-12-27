/** A problem the person can do something about. The message is shown to them as written. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export const notFound = (what = "That record") => new UserError(`${what} could not be found.`, 404);
export const forbidden = (message = "You don't have permission to do that.") => new UserError(message, 403);

/** Logs what went wrong for us, without request contents, and gives the person something safe to read. */
export function explain(error: unknown, where: string): { message: string; status: number } {
  if (error instanceof UserError) return { message: error.message, status: error.status };
  const e = error as { name?: string; message?: string; code?: string; stack?: string; cause?: { message?: string; code?: string } };
  // Database errors can quote the values being saved, so log the cause's code and message only.
  console.error(JSON.stringify({ level: "error", where, name: e?.name, code: e?.cause?.code ?? e?.code, message: e?.cause?.message ?? e?.message?.split("\n")[0], at: e?.stack?.split("\n").find((l) => l.includes("/src/"))?.trim() }));
  return { message: "Something went wrong on our side. Nothing was saved. Please try again.", status: 500 };
}
