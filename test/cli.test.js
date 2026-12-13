'use strict';

const path = require('path');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const test = require('node:test');
const assert = require('node:assert/strict');

const pkg = require('../package.json');

const execFileAsync = promisify(execFile);
const CLI_PATH = path.join(__dirname, '..', 'cli.js');
const TRACE_PATH = path.join(__dirname, '..', 'core', 'test', 'assets', 'progressive-app.json');

function runCli(args) {
	return execFileAsync(process.execPath, [CLI_PATH, ...args]);
}

test('cli --help prints usage and exits 0', async () => {
	const {stdout} = await runCli(['--help']);
	assert.match(stdout, /Usage/);
	assert.match(stdout, /speedline <timeline>/);
});

test('cli -v prints package version and exits 0', async () => {
	const {stdout} = await runCli(['-v']);
	assert.equal(stdout.trim(), pkg.version);
});

test('cli computes speed index for trace file', async () => {
	const {stdout} = await runCli([TRACE_PATH]);
	assert.match(stdout, /First Visual Change: 1074/);
	assert.match(stdout, /Speed Index: 1134\.\d/);
	assert.match(stdout, /Perceptual Speed Index: 1156\.\d/);
});

test('cli supports --pretty and --fast flags', async () => {
	const {stdout, stderr} = await runCli(['--pretty', '--fast', TRACE_PATH]);
	assert.match(stderr, /WARNING: using --fast/);
	assert.match(stdout, /Recording duration/);
	assert.match(stdout, /Histogram perceptual visual progress:/);
});

test('cli exits non-zero on missing file argument or unknown flag', async () => {
	await assert.rejects(() => runCli([]), err => {
		assert.equal(err.code, 1);
		assert.match(err.stderr, /specify a file path/);
		return true;
	});

	await assert.rejects(() => runCli(['--unknown-flag']), err => {
		assert.equal(err.code, 1);
		assert.match(err.stderr, /Unknown option/);
		return true;
	});
});
