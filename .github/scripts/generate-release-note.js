import fs from 'node:fs';
import path from 'node:path';

const tag = process.env.GITHUB_REF_NAME;
if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
  throw new Error('Expected a stable PiTTY release tag');
}

const version = tag.slice(1);
const baseUrl = `https://github.com/aenerv7/PiTTY/releases/download/${tag}/PiTTY-${version}`;
const content = `## Downloads

- [macOS Apple Silicon (DMG)](${baseUrl}-mac-arm64.dmg)
- [Windows x64 (NSIS)](${baseUrl}-win-x64.exe)
`;

// Include editorial highlights only for their own tag.
const highlightsPath = path.join(import.meta.dirname, '..', 'release-notes', `${tag}.md`);
const highlights = fs.existsSync(highlightsPath) ? fs.readFileSync(highlightsPath, 'utf8').trim() : '';
fs.writeFileSync('release_notes.md', highlights ? `${highlights}\n\n${content}` : content);
