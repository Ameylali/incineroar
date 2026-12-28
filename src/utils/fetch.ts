import axios from 'axios';
import { execFile } from 'child_process';
import { Agent } from 'https';
import { setTimeout as delay } from 'timers/promises';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

// Configure custom HTTPS agent to handle connectivity issues
const httpsAgent = new Agent({
  keepAlive: true,
  timeout: 60000,
  family: 4, // Force IPv4 only to avoid IPv6 issues
});

// Configure axios defaults for better connectivity
const axiosInstance = axios.create({
  timeout: 60000, // Increased to 60 seconds
  maxRedirects: 10,
  httpsAgent,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,application/xml,application/json;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate',
    Connection: 'keep-alive',
  },
});

// Fallback method using curl
const fetchWithCurl = async (
  url: string,
  signal?: AbortSignal,
): Promise<string> => {
  try {
    const { stdout } = await execFileAsync(
      'curl',
      [
        '--fail',
        '--location',
        '--connect-timeout',
        '30',
        '--max-time',
        '60',
        '--header',
        'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        '--',
        url,
      ],
      { maxBuffer: 20 * 1024 * 1024, signal },
    );
    signal?.throwIfAborted();
    return stdout;
  } catch (error) {
    signal?.throwIfAborted();
    throw new Error(`Curl failed: ${(error as Error).message}`);
  }
};

// Reusable function to fetch HTML data with axios + curl fallback and retry logic
export const fetchRawData = async (
  url: string,
  retries = 3,
  signal?: AbortSignal,
): Promise<string> => {
  signal?.throwIfAborted();
  let lastError: Error | undefined = undefined;

  for (let attempt = 1; attempt <= retries; attempt++) {
    signal?.throwIfAborted();
    try {
      console.log(`Fetching ${url} - Attempt ${attempt}/${retries}...`);

      try {
        const response = await axiosInstance.get<string>(url, { signal });
        signal?.throwIfAborted();
        return response.data;
      } catch (_err) {
        signal?.throwIfAborted();
        console.warn(`Axios failed for ${url}, trying curl fallback...`);
        return await fetchWithCurl(url, signal);
      }
    } catch (_error) {
      signal?.throwIfAborted();
      const error = _error as Error;
      lastError = error;
      console.error(`Fetch attempt ${attempt} failed:`, error);

      if (attempt < retries) {
        const waitTime = attempt * 5000; // Progressive delay: 5s, 10s, 15s
        console.log(`Waiting ${waitTime}ms before retry...`);
        try {
          await delay(waitTime, undefined, { signal });
        } catch (error) {
          signal?.throwIfAborted();
          throw error;
        }
      }
    }
  }

  if (lastError !== undefined) throw lastError;

  return '';
};
