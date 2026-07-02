/** Coded error used across engines so failures are always classified. */
export class CrawlError extends Error {
  code: string;
  httpStatus?: number;
  constructor(code: string, message?: string, httpStatus?: number, options?: { cause?: unknown }) {
    super(message ?? code, options);
    this.name = "CrawlError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}
