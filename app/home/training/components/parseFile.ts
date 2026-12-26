import escapeRegExp from 'lodash.escaperegexp';

export const parseFile = (content: string, username?: string) => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(content, 'text/html');
  const elements = doc.getElementsByClassName('battle-log-data');
  const data = elements[0].innerHTML ?? '';
  let playerTag: 'p1' | 'p2' = 'p1';
  if (username) {
    const regex = new RegExp(`\\|player\\|p2\\|${escapeRegExp(username)}`, 'i');
    if (data.match(regex)) {
      playerTag = 'p2';
    }
  }
  return { data, playerTag };
};
