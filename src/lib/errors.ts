export class AppError extends Error {
  readonly status: number;
  readonly detail?: string;

  constructor(message: string, status = 500, detail?: string) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.detail = detail;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(message, 404);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid request', detail?: string) {
    super(message, 400, detail);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict') {
    super(message, 409);
  }
}

export class ConfigError extends AppError {
  constructor(message: string) {
    super(message, 503);
  }
}
