import { getPlayerTag } from './showdownLog';

export const parseFile = (content: string, username?: string) => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(content, 'text/html');
  const elements = doc.getElementsByClassName('battle-log-data');
  if (elements.length === 0) {
    throw new Error('Not a Showdown replay');
  }
  const data = elements[0].innerHTML ?? '';
  return { data, playerTag: getPlayerTag(data, username) };
};
