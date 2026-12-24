// A reason to stop that the app shows as it is, so in Dutch and with what to do about it.
export class ImportError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}
