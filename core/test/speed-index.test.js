'use strict';

const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

const frame = require('../lib/frame');
const speedIndex = require('../lib/speed-index');

const asset = name => path.join(__dirname, 'assets', name);

function calculateVisualProgressFromImages(images = [], delay = 1000) {
	const startTs = Date.now();

	const frames = images.map((imgPath, i) => {
		const imgBuff = fs.readFileSync(imgPath);
		return frame.create(imgBuff, startTs + i * delay);
	});

	return {
		startTs,
		frames: speedIndex.calculateVisualProgress(frames)
	};
}

test('fast mode allowable change shrinks over time', () => {
	assert.equal(speedIndex.calculateFastModeAllowableChange(0), 5);
	assert.equal(speedIndex.calculateFastModeAllowableChange(1000), 3);
	assert.ok(speedIndex.calculateFastModeAllowableChange(10000) - 1 < 0);
});

test('frame similarity should reflect SSIM', () => {
	const data = calculateVisualProgressFromImages([
		asset('frameA.jpg'),
		asset('frameC.jpg')
	]);

	const similarity = speedIndex.calculateFrameSimilarity(data.frames[0], data.frames[1]);
	assert.equal(Math.floor(similarity * 100), 78);
	// You should be able to reproduce this result (78) on http://darosh.github.io/image-ssim-js/test/browser_test.html
	// However, you'll need some hacks: https://github.com/pmdartus/speedline/pull/42/files#r112545467
});

test('visual progress should be 100 if there is a single frame only', () => {
	const data = calculateVisualProgressFromImages([asset('grayscale.jpg')]);
	assert.equal(data.frames[0].getProgress(), 100);
});

test('visual progress should be 100 if there is not change', () => {
	const data = calculateVisualProgressFromImages([
		asset('grayscale.jpg'),
		asset('grayscale.jpg')
	]);

	for (const f of data.frames) {
		assert.equal(f.getProgress(), 100);
	}
});

test('visual progress should have 0 and 100 for different images', () => {
	const data = calculateVisualProgressFromImages([
		asset('Solid_black.jpg'),
		asset('grayscale.jpg')
	]);

	assert.equal(data.frames[0].getProgress(), 0);
	assert.equal(data.frames[1].getProgress(), 100);
});

test('perceptual progress should use SSIM', () => {
	const data = calculateVisualProgressFromImages([
		asset('frameWhite.jpg'),
		asset('frameA.jpg'),
		asset('frameB.jpg'),
		asset('frameC.jpg')
	]);

	speedIndex.calculatePerceptualProgress(data.frames);

	const visualProgress = data.frames.map(f => Math.floor(f.getProgress()));
	const perceptualProgress = data.frames.map(f => Math.floor(f.getPerceptualProgress()));

	assert.equal(perceptualProgress[0], 0);
	assert.equal(perceptualProgress[1], 59);
	assert.equal(perceptualProgress[2], 69);
	assert.equal(perceptualProgress[3], 100);

	// perceptual progress should respond well to early in-place structure
	assert.ok(visualProgress[1] < perceptualProgress[1]);
	// perceptual progress should be less influenced by color-only changes
	assert.ok(visualProgress[2] - visualProgress[1] > perceptualProgress[2] - perceptualProgress[1]);
});

test('speed index calculate the right value', () => {
	const data = calculateVisualProgressFromImages([
		asset('Solid_black.jpg'),
		asset('grayscale.jpg')
	]);

	const indexes = speedIndex.calculateSpeedIndexes(data.frames, data);
	assert.equal(indexes.speedIndex, 1000);
});

test('speed indexes calculated for trace w/ 1 frame @ 4242ms', async () => {
	const data = await frame.extractFramesFromTimeline(asset('oneframe-content.json'));
	speedIndex.calculateVisualProgress(data.frames);
	speedIndex.calculatePerceptualProgress(data.frames);
	const indexes = speedIndex.calculateSpeedIndexes(data.frames, data);
	assert.equal(Math.floor(indexes.speedIndex), 4242);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 4242);
});

test('speed indexes calculated for 2 frame (blank @1s, content @ 2s) trace', async () => {
	const data = await frame.extractFramesFromTimeline(asset('twoframes-blank_content.json'));
	speedIndex.calculateVisualProgress(data.frames);
	speedIndex.calculatePerceptualProgress(data.frames);
	const indexes = speedIndex.calculateSpeedIndexes(data.frames, data);
	assert.equal(Math.floor(indexes.speedIndex), 1970);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 2000);
});

test('speed indexes calculated for 2 frame (content @1s, more content @2s) trace', async () => {
	const data = await frame.extractFramesFromTimeline(asset('twoframes-content_more.json'));
	speedIndex.calculateVisualProgress(data.frames);
	speedIndex.calculatePerceptualProgress(data.frames);
	const indexes = speedIndex.calculateSpeedIndexes(data.frames, data);
	assert.equal(Math.floor(indexes.speedIndex), 1040);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 1030);
});

test('speed indexes calculated for 3 frame (blank @1s, content @2s, more content @3s) trace', async () => {
	const data = await frame.extractFramesFromTimeline(asset('threeframes-blank_content_more.json'));
	speedIndex.calculateVisualProgress(data.frames);
	speedIndex.calculatePerceptualProgress(data.frames);
	const indexes = speedIndex.calculateSpeedIndexes(data.frames, data);
	assert.equal(Math.floor(indexes.speedIndex), 2040);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 2030);
});

test('speed indexes calculated for realistic trace', async () => {
	const data = await frame.extractFramesFromTimeline(asset('progressive-app-m59.json'));
	speedIndex.calculateVisualProgress(data.frames);
	speedIndex.calculatePerceptualProgress(data.frames);
	const indexes = speedIndex.calculateSpeedIndexes(data.frames, data);
	assert.equal(Math.floor(indexes.speedIndex), 542);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 578);
});

test('speed indexes calculated with --fast', () => {
	const mockInitialFrame = fs.readFileSync(asset('frameWhite.jpg'));
	const mockTargetFrame = fs.readFileSync(asset('frameC.jpg'));
	const mockData = getMockProgressFramesForFast(mockInitialFrame, mockTargetFrame);
	speedIndex.calculateVisualProgress(mockData.frames, {fastMode: true});
	speedIndex.calculatePerceptualProgress(mockData.frames, {fastMode: true});

	const indexes = speedIndex.calculateSpeedIndexes(mockData.frames, mockData.data);
	assert.equal(Math.floor(indexes.speedIndex), 4360);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 4360);

	// Ensure we skipped computation of most of the 60 fps frames
	const interpolatedFrames = mockData.frames.filter(f => f.isProgressInterpolated());
	const interpolatedPerceptualFrames = mockData.frames.filter(f => f.isPerceptualProgressInterpolated());
	assert.equal(interpolatedFrames.length, 107);
	assert.equal(interpolatedPerceptualFrames.length, 107);
});

test('speed indexes calculated with --fast do not skip large time periods', () => {
	const mockData = {frames: [], data: {startTs: 0}};
	const whiteFrame = fs.readFileSync(asset('frameWhite.jpg'));
	const targetFrame = fs.readFileSync(asset('frameC.jpg'));
	mockData.frames.push(frame.create(whiteFrame, 10000));
	mockData.frames.push(frame.create(whiteFrame, 20000));
	mockData.frames.push(frame.create(targetFrame, 30000));
	mockData.frames.push(frame.create(whiteFrame, 40000));
	mockData.frames.push(frame.create(targetFrame, 50000));
	speedIndex.calculateVisualProgress(mockData.frames, {fastMode: true});
	speedIndex.calculatePerceptualProgress(mockData.frames, {fastMode: true});

	const indexes = speedIndex.calculateSpeedIndexes(mockData.frames, mockData.data);
	assert.equal(Math.floor(indexes.speedIndex), 40000);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 40000);
});

test('speed index starts summing from first paint', () => {
	const mockData = getMockProgessFrames();
	/**
	 *  We've generated frames with this visual progress curve (0, 0, 25, 75, 100)
	 *
	 *      ___________________________________________________
	 *  100 |░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░██████████
	 *   75 |░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░▄▄▄▄▄▄▄▄▄▄██████████
	 *   50 |░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████████████████
	 *   25 |░░░░░░░░░░░░░░░░░░░░▄▄▄▄▄▄▄▄▄▄████████████████████
	 *    0 |░░░░░░░░░░░░░░░░░░░░██████████████████████████████
	 *      ----------|----------|---------|---------|---------
	 *      0         1000      2000      3000      4000
	 *
	 *	Speed Index is the area above the curve (goo.gl/0YZ7TP). Second by second:
	 *          1000    +  1000   +   750  +   250   +   0
	 *  Our total sum, and thus our Speed Index, is 3000.
	 */

	const indexes = speedIndex.calculateSpeedIndexes(mockData.frames, mockData.data);
	assert.equal(Math.floor(indexes.speedIndex), 3000);
	assert.equal(Math.floor(indexes.perceptualSpeedIndex), 3000);
});

test('perceptual progress should be 100 when frames are identical', () => {
	const imgBuff = fs.readFileSync(asset('frameWhite.jpg'));
	const single = [frame.create(imgBuff, 0)];
	speedIndex.calculatePerceptualProgress(single);
	assert.equal(single[0].getPerceptualProgress(), 100);

	const pair = [frame.create(imgBuff, 0), frame.create(imgBuff, 1000)];
	speedIndex.calculatePerceptualProgress(pair);
	assert.equal(pair[0].getPerceptualProgress(), 100);
	assert.equal(pair[1].getPerceptualProgress(), 100);

	const otherBuff = fs.readFileSync(asset('frameA.jpg'));
	const flash = [frame.create(imgBuff, 0), frame.create(otherBuff, 500), frame.create(imgBuff, 1000)];
	speedIndex.calculatePerceptualProgress(flash);
	assert.equal(flash[0].getPerceptualProgress(), 100);
	assert.equal(flash[1].getPerceptualProgress(), 0);
	assert.equal(flash[2].getPerceptualProgress(), 100);
});

test('perceptualSpeedIndex uses perceptual firstPaint independently of visual progress', () => {
	const f0 = frame.create(null, 0);
	const f1 = frame.create(null, 1000);
	const f2 = frame.create(null, 2000);

	f0.setProgress(0);
	f1.setProgress(0);
	f2.setProgress(100);

	f0.setPerceptualProgress(0);
	f1.setPerceptualProgress(50);
	f2.setPerceptualProgress(100);

	const indexes = speedIndex.calculateSpeedIndexes([f0, f1, f2], {startTs: 0});
	assert.equal(indexes.speedIndex, 2000);
	assert.equal(indexes.perceptualSpeedIndex, 1500);
});

function getMockProgessFrames() {
	// first two frames show no movement
	const f0 = frame.create(null, 0);
	const f1 = frame.create(null, 1000);
	f0.setPerceptualProgress(0);
	f1.setPerceptualProgress(0);
	f0.setProgress(0);
	f1.setProgress(0);
	// f2 at 2s is first paint  (25% vc)
	const f2 = frame.create(null, 2000);
	f2.setPerceptualProgress(25);
	f2.setProgress(25);
	// f3 at 3s fleshes it out (75% vc)
	const f3 = frame.create(null, 3000);
	f3.setPerceptualProgress(75);
	f3.setProgress(75);
	// f4 at 4s completes things (100% vc)
	const f4 = frame.create(null, 4000);
	f4.setPerceptualProgress(100);
	f4.setProgress(100);

	const frames = [f0, f1, f2, f3, f4];
	const data = {startTs: 0};
	return {
		frames,
		data
	};
}

function getMockProgressFramesForFast(initialBuff, targetBuff) {
	const frames = [];

	// first push 60 fps from 0% -> 3%
	for (let i = 0; i < 60; i++) {
		const f = frame.create(initialBuff, 0 + 16 * i);
		f.setProgress(i * 3 / 60);
		f.setPerceptualProgress(i * 3 / 60);
		frames.push(f);
	}

	// then push 60 fps 50% -> 53%
	for (let i = 0; i < 60; i++) {
		const f = frame.create(null, 1000 + 16 * i);
		f.setProgress(50 + i * 3 / 60);
		f.setPerceptualProgress(50 + i * 3 / 60);
		frames.push(f);
	}

	// then push final major frames 60% -> 100%
	for (let i = 6; i <= 10; i++) {
		const f = frame.create(targetBuff, i * 1000);
		f.setProgress(i * 10);
		f.setPerceptualProgress(i * 10);
		frames.push(f);
	}

	const data = {startTs: 0};
	return {frames, data};
}
