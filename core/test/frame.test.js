'use strict';

const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const frame = require('../lib/frame');

const asset = name => path.join(__dirname, 'assets', name);
const DEFAULT_IMAGE = fs.readFileSync(asset('Solid_black.jpg'));
const DEFAULT_TS = Date.now();

test('getTimeStamp returns the right timestamps', () => {
	const f = frame.create(DEFAULT_IMAGE, DEFAULT_TS);
	assert.equal(f.getTimeStamp(), DEFAULT_TS);
});

test('getHistogram get the right histogram for black pixel', () => {
	const res = frame.create(DEFAULT_IMAGE, DEFAULT_TS).getHistogram();

	for (const x of res) {
		assert.ok(x[0] > 0, 'Lowest pixel doesn\'t match with black');
	}
});

test('getHistogram should not take into account white pixels', () => {
	const imgBuff = fs.readFileSync(asset('grayscale.jpg'));
	const res = frame.create(imgBuff, DEFAULT_TS).getHistogram();

	for (const x of res) {
		assert.equal(x[255], 0, 'Highest pixel is not white');
	}
});

test('getHistogram should take into account brightly colored pixels', () => {
	const imgBuff = fs.readFileSync(asset('rainbow.jpg'));
	const res = frame.create(imgBuff, DEFAULT_TS).getHistogram();

	for (const x of res) {
		assert.ok(x[255] > 0);
	}
});

test('frames can set and retrieve progress', () => {
	const PROGRESS = 43;
	const f = frame.create(DEFAULT_IMAGE, DEFAULT_TS);

	f.setProgress(PROGRESS);
	assert.equal(f.getProgress(), PROGRESS);
});

test('extract frames from timeline should return a data object with an array of frames', async () => {
	const data = await frame.extractFramesFromTimeline(asset('nyt.json'));
	assert.equal(data.startTs, 282644630.041, 'data.startTs doesn\'t match expected value');
	assert.ok(data.endTs, 'data.endTs doesn\'t exist');
	assert.equal(Array.isArray(data.frames), true, 'Frames is not an array');
});

test('extract frames should support json', async () => {
	const trace = JSON.parse(fs.readFileSync(asset('progressive-app.json'), 'utf-8'));
	const data = await frame.extractFramesFromTimeline(trace);
	assert.equal(data.startTs, 103204916.772, 'data.startTs doesn\'t match expected value');
	assert.equal(Array.isArray(data.frames), true, 'Frames is not an array');
	assert.equal(data.frames.length, 6, 'Number of frames is incorrect');
});

test('extract frames should drop duplicates', async () => {
	const trace = {traceEvents: []};
	const duplicateImage = fs.readFileSync(asset('frameA.jpg')).toString('base64');
	for (let i = 0; i < 1000; i++) {
		trace.traceEvents.push({
			cat: 'disabled-by-default-devtools.screenshot',
			ts: i * 1000,
			args: {snapshot: duplicateImage}
		});
	}

	const newImage = fs.readFileSync(asset('frameC.jpg')).toString('base64');
	trace.traceEvents.push({
		cat: 'disabled-by-default-devtools.screenshot',
		ts: 1001 * 1000,
		args: {snapshot: newImage}
	});

	const data = await frame.extractFramesFromTimeline(trace);
	assert.equal(Array.isArray(data.frames), true, 'Frames is not an array');
	assert.equal(data.frames.length, 3, 'Number of frames is incorrect');
});

test('extract frames from timeline supports options', async () => {
	const data = await frame.extractFramesFromTimeline(asset('progressive-app.json'), {timeOrigin: 103206183179});
	assert.equal(data.startTs, 103206183.179, 'data.startTs doesn\'t match supplied timeOrigin value');
	assert.ok(data.endTs, 'data.endTs doesn\'t exist');
	assert.equal(Array.isArray(data.frames), true, 'Frames is not an array');
	assert.equal(data.frames.length, 4, 'Frames were not filtered');
});

test('extract frames rejects cleanly on nonexistent file and invalid trace format', async () => {
	await assert.rejects(() => frame.extractFramesFromTimeline(asset('does-not-exist.json')), {
		code: 'ENOENT'
	});
	await assert.rejects(() => frame.extractFramesFromTimeline(asset('Solid_black.jpg')), err => {
		assert.match(err.message, /Invalid JSON/);
		assert.ok(err.cause instanceof SyntaxError);
		return true;
	});
	await assert.rejects(() => frame.extractFramesFromTimeline(null), /Invalid trace format/);
	await assert.rejects(() => frame.extractFramesFromTimeline({traceEvents: []}), /No screenshots found/);
});

test('extract frames ignores events missing cat or snapshot', async () => {
	const img = fs.readFileSync(asset('frameA.jpg')).toString('base64');
	const data = await frame.extractFramesFromTimeline([
		{ts: 1000},
		{cat: 'disabled-by-default-devtools.screenshot', ts: 2000, args: {}},
		{cat: 'disabled-by-default-devtools.screenshot', ts: 3000, args: {snapshot: ''}},
		{cat: 'disabled-by-default-devtools.screenshot', ts: 4000, args: {snapshot: img}}
	]);
	assert.equal(data.frames.length, 2);
});

test('getParsedImage does not retain decoded RGBA buffers on frame closures', () => {
	const f = frame.create(DEFAULT_IMAGE, DEFAULT_TS);
	const first = f.getParsedImage();
	const second = f.getParsedImage();
	assert.notEqual(first, second);
	assert.equal(f.getHistogram(), f.getHistogram());
});

test('synthesized white frame provides zeroed histogram and valid JPEG image', async () => {
	const data = await frame.extractFramesFromTimeline(asset('progressive-app.json'));
	const white = data.frames[0];
	const hist = white.getHistogram();
	assert.equal(hist.length, 3);
	assert.equal(hist[0].reduce((a, b) => a + b, 0), 0);

	const jpg = white.getImage();
	assert.equal(Buffer.isBuffer(jpg), true);
	assert.equal(jpg[0], 0xFF);
	assert.equal(jpg[1], 0xD8);
});
