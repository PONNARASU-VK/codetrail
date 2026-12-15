// An error that carries an HTTP status code, e.g. throw new HttpError(404, 'Not found')
export class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field; // which form field is wrong (optional)
  }
}
export const fail = (field, message) => {
  throw new HttpError(400, message, field);
};
// Express 4 does not catch errors from async functions by itself, so we wrap them.
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
