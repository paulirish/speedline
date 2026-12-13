'use strict';

const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const speedline = require('..');

const TIMELINE_PATH = path.join(__dirname, 'assets/progressive-app.json');

test('speedline return object should contain timing informations', async () => {
	const results = await speedline(TIMELINE_PATH);
	assert.equal(typeof results.first, 'number');
	assert.equal(typeof results.complete, 'number');
	assert.equal(typeof results.duration, 'number');
});

test('speedline return object should contain speed index', async () => {
	const results = await speedline(TIMELINE_PATH);
	assert.equal(typeof results.speedIndex, 'number');
	assert.equal(Math.floor(results.speedIndex), 1134);
	assert.equal(Math.floor(results.perceptualSpeedIndex), 1156);
});

test('speedline return object should only compute what is asked', async () => {
	const psiResults = await speedline(TIMELINE_PATH, {include: 'perceptualSpeedIndex'});
	assert.equal(typeof psiResults.speedIndex, 'undefined');
	assert.equal(Math.floor(psiResults.perceptualSpeedIndex), 1156);

	const siResults = await speedline(TIMELINE_PATH, {include: 'speedIndex'});
	assert.equal(Math.floor(siResults.speedIndex), 1134);
	assert.equal(typeof siResults.perceptualSpeedIndex, 'undefined');
});

test('speedline can takes timeOrigin option and adjusts results', async () => {
	const results = await speedline(TIMELINE_PATH, {timeOrigin: 103205446186});
	assert.equal(typeof results.speedIndex, 'number');
	assert.equal(Math.floor(results.speedIndex), 604);
});

test('speedline return object should contain frames informations', async () => {
	const results = await speedline(TIMELINE_PATH);
	assert.equal(Array.isArray(results.frames), true);
});

test('speedline rejects on unrecognized include option', async () => {
	await assert.rejects(() => speedline(TIMELINE_PATH, {include: 'bogus'}), /Unrecognized include option/);
});

test('speedline return object exposes monotonic clock timestamps', async () => {
	const results = await speedline(TIMELINE_PATH);
	assert.deepEqual(Object.keys(results.timestamps).sort(), ['beginning', 'complete', 'end', 'first']);
	assert.equal(results.timestamps.beginning, results.beginning);
	assert.equal(results.timestamps.end, results.end);
	assert.equal(Math.floor(results.timestamps.first - results.timestamps.beginning), results.first);
	assert.equal(Math.floor(results.timestamps.complete - results.timestamps.beginning), results.complete);
	assert.ok(results.timestamps.first > results.timestamps.beginning);
	assert.ok(results.timestamps.complete >= results.timestamps.first);
	assert.ok(results.timestamps.end >= results.timestamps.complete);
});
