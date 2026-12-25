// Opens a page in the computer's default browser, for `npm start`.
import { spawn } from 'node:child_process';

const COMMANDS = {
  darwin: ['open'],
  win32: ['cmd', '/c', 'start', ''], // the empty string is the window title `start` expects first
};

export function openInBrowser(url) {
  const [command, ...args] = COMMANDS[process.platform] ?? ['xdg-open'];
  const child = spawn(command, [...args, url], { stdio: 'ignore', detached: true });
  child.on('error', () => console.warn(`Couldn't open a browser. Go to ${url} yourself.`));
  child.unref();
}
