export class MissingConfigError extends Error {
  envVariable: string;

  constructor(envVariable: string) {
    super(
      `Missing env variable ${envVariable}. Found value ${process.env[envVariable]}`,
    );
    this.envVariable = envVariable;
  }
}

export class MissingDBConnectionError extends Error {
  constructor() {
    super('Not connected to DB, did you call DBConnection.connect()?');
  }
}

export class EmailSendError extends Error {
  constructor(error: unknown) {
    super('Failed to send email', { cause: error });
  }
}

export class DisallowedUrlError extends Error {
  constructor() {
    super('Only https URLs from pokedata.ovh or www.pokedata.ovh can be used');
  }
}

export class InvalidJsonError extends Error {
  constructor() {
    super('Invalid JSON data');
  }
}
