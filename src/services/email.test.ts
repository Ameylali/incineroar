import axios from 'axios';

import { EmailSendError, MissingConfigError } from '../utils/errors';
import EmailService from './email';

jest.mock('axios');

const email = {
  to: 'player@example.com',
  from: 'noreply@example.com',
  subject: 'Tournament imported',
  body: 'Done',
};

describe('EmailService', () => {
  const apiKey = process.env.SENDWITH_API_KEY;
  let post: jest.SpiedFunction<typeof axios.post>;

  beforeEach(() => {
    process.env.SENDWITH_API_KEY = 'test-key';
    post = jest.spyOn(axios, 'post');
  });

  afterEach(() => {
    if (apiKey === undefined) delete process.env.SENDWITH_API_KEY;
    else process.env.SENDWITH_API_KEY = apiKey;
  });

  it('needs an API key', () => {
    delete process.env.SENDWITH_API_KEY;

    expect(() => new EmailService()).toThrow(MissingConfigError);
  });

  it('sends the email with the API key', async () => {
    post.mockResolvedValueOnce({ data: { id: 'sent' } });

    await expect(new EmailService().sendEmail(email)).resolves.toEqual({
      id: 'sent',
    });
    expect(post).toHaveBeenCalledWith(
      'https://app.sendwith.email/api/send',
      {
        message: {
          to: [{ email: email.to }],
          from: { email: email.from },
          subject: email.subject,
          body: email.body,
        },
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-key',
        },
      },
    );
  });

  it('wraps delivery failures', async () => {
    const failure = new Error('503');
    post.mockRejectedValueOnce(failure);

    const sending = new EmailService().sendEmail(email);

    await expect(sending).rejects.toThrow(EmailSendError);
    await expect(sending).rejects.toHaveProperty('cause', failure);
  });
});
