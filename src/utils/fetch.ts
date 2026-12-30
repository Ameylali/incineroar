import axios from 'axios';
import { execFile } from 'child_process';
import { Agent } from 'https';
import { setTimeout as delay } from 'timers/promises';
import { promisify } from 'util';

import { DisallowedUrlError } from './errors';

const execFileAsync = promisify(execFile);

const ALLOWED_HOSTS = ['pokedata.ovh', 'www.pokedata.ovh'];
const MAX_REDIRECTS = 10;

// Configure custom HTTPS agent to handle connectivity issues
const httpsAgent = new Agent({
  keepAlive: true,
  timeout: 60000,
  family: 4, // Force IPv4 only to avoid IPv6 issues
});

// Configure axios defaults for better connectivity
const axiosInstance = axios.create({
  timeout: 60000, // Increased to 60 seconds
  // redirects are followed by fetchFollowingRedirects, which checks them
  maxRedirects: 0,
  validateStatus: (status) => status >= 200 && status < 400,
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

/** Returns the normalized URL, so it is requested exactly as it was checked. */
const getAllowedUrl = (url: string) => {
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  if (
    parsed?.protocol !== 'https:' ||
    !ALLOWED_HOSTS.includes(parsed.hostname) ||
    parsed.port !== ''
  ) {
    throw new DisallowedUrlError();
  }
  return parsed.href;
};

interface FetchResult {
  data: string;
  redirect?: string;
}

const fetchWithAxios = async (
  url: string,
  signal?: AbortSignal,
): Promise<FetchResult> => {
  const response = await axiosInstance.get<string>(url, { signal });
  const location = response.headers.location as string | undefined;
  if (response.status >= 300 && location) {
    return { data: '', redirect: new URL(location, url).href };
  }
  return { data: response.data };
};

// Fallback method using curl
const fetchWithCurl = async (
  url: string,
  signal?: AbortSignal,
): Promise<FetchResult> => {
  try {
    const { stdout } = await execFileAsync(
      'curl',
      [
        '--fail',
        '--proto',
        '=https',
        '--connect-timeout',
        '30',
        '--max-time',
        '60',
        '--header',
        'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        // appends the target of a redirect instead of following it
        '--write-out',
        '\n%{redirect_url}',
        '--',
        url,
      ],
      { maxBuffer: 20 * 1024 * 1024, signal },
    );
    signal?.throwIfAborted();
    const end = stdout.lastIndexOf('\n');
    return {
      data: stdout.slice(0, end),
      redirect: stdout.slice(end + 1) || undefined,
    };
  } catch (error) {
    signal?.throwIfAborted();
    throw new Error(`Curl failed: ${(error as Error).message}`);
  }
};

const fetchFollowingRedirects = async (url: string, signal?: AbortSignal) => {
  let target = url;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    let result: FetchResult;
    try {
      result = await fetchWithAxios(target, signal);
      signal?.throwIfAborted();
    } catch (_err) {
      signal?.throwIfAborted();
      console.warn(`Axios failed for ${target}, trying curl fallback...`);
      result = await fetchWithCurl(target, signal);
    }
    if (result.redirect === undefined) {
      return result.data;
    }
    target = getAllowedUrl(result.redirect);
  }
  throw new Error(`Too many redirects for ${url}`);
};

// Reusable function to fetch HTML data with axios + curl fallback and retry logic
export const fetchRawData = async (
  url: string,
  retries = 3,
  signal?: AbortSignal,
): Promise<string> => {
  signal?.throwIfAborted();
  const allowedUrl = getAllowedUrl(url);
  let lastError: Error | undefined = undefined;

  for (let attempt = 1; attempt <= retries; attempt++) {
    signal?.throwIfAborted();
    try {
      console.log(`Fetching ${url} - Attempt ${attempt}/${retries}...`);
      return await fetchFollowingRedirects(allowedUrl, signal);
    } catch (_error) {
      signal?.throwIfAborted();
      if (_error instanceof DisallowedUrlError) throw _error;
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
