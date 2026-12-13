#!/usr/bin/env node
'use strict';

const path = require('path');
const {parseArgs} = require('node:util');
const babar = require('babar');

const pkg = require('./package.json');
const speedIndex = require('.');

const OUTPUT_GREEN = '\x1b[32m';
const OUTPUT_BOLD = '\x1b[1m';
const OUTPUT_RESET = '\x1b[22m\x1b[39m';

const HELP_TEXT = [
	'',
	`  ${pkg.description}`,
	'',
	'  Usage',
	'    $ speedline <timeline> [options]',
	'',
	'  Options',
	'    --pretty     Pretty print the output',
	'    --fast       Skip parsing frames between similar ones',
	'                   Disclaimer: may result in different metrics due to skipped frames',
	'    -h, --help   Show help',
	'    -v, --version  Show version',
	'',
	'  Examples',
	'    $ speedline ./timeline.json',
	''
].join('\n');

/** @param {speedIndex.Output<'all'>} res */
function display(res) {
	const startTs = res.beginning;
	const visualProgress = res.frames.map(frame => {
		const ts = Math.floor(frame.getTimeStamp() - startTs);
		return `${ts}=${Math.floor(frame.getProgress())}%`;
	}).join(', ');

	const visualPerceptualProgress = res.frames.map(frame => {
		const ts = Math.floor(frame.getTimeStamp() - startTs);
		return `${ts}=${Math.floor(frame.getPerceptualProgress())}%`;
	}).join(', ');

	const log = [
		`First Visual Change: ${res.first}`,
		`Visually Complete: ${res.complete}`,
		'',
		`Speed Index: ${res.speedIndex.toFixed(1)}`,
		`Visual Progress: ${visualProgress}`,
		'',
		`Perceptual Speed Index: ${res.perceptualSpeedIndex.toFixed(1)}`,
		`Perceptual Visual Progress: ${visualPerceptualProgress}`
	].join('\n');
	console.log(log);
}

/** @param {speedIndex.Output<'all'>} res */
function displayPretty(res) {
	/** @param {string} content */
	const green = content => OUTPUT_GREEN + content + OUTPUT_RESET;
	/** @param {string} content */
	const bold = content => OUTPUT_BOLD + content + OUTPUT_RESET;

	console.log([
		`${bold('Recording duration')}: ${green(res.duration + ' ms')}  (${res.frames.length} frames found)`,
		`${bold('First visual change')}: ${green(res.first + ' ms')}`,
		`${bold('Last visual change')}: ${green(res.complete + ' ms')}`,
		`${bold('Speed Index')}: ${green(res.speedIndex.toFixed(1))}`,
		`${bold('Perceptual Speed Index')}: ${green(res.perceptualSpeedIndex.toFixed(1))}`,
		'',
		`${bold('Histogram visual progress:')}`
	].join('\n'));

	const baseTs = res.frames[0].getTimeStamp();

	const progress = res.frames.map(frame => [frame.getTimeStamp() - baseTs, frame.getProgress()]);
	console.log(babar(progress, {grid: 'grey'}));

	console.log(bold('Histogram perceptual visual progress:'));
	const perceptualProgress = res.frames.map(frame => [frame.getTimeStamp() - baseTs, frame.getPerceptualProgress()]);
	console.log(babar(perceptualProgress, {grid: 'grey'}));
}

/**
 * @param {unknown} err
 * @return {never}
 */
function handleError(err) {
	if (err instanceof Error) {
		console.error(err.message);
		if (err.stack) {
			console.error(err.stack);
		}
	} else {
		console.error(String(err));
	}

	process.exit(1);
}

let parsed;
try {
	parsed = parseArgs({
		options: {
			pretty: {type: 'boolean', default: false},
			fast: {type: 'boolean', default: false},
			help: {type: 'boolean', short: 'h', default: false},
			version: {type: 'boolean', short: 'v', default: false}
		},
		allowPositionals: true
	});
} catch (err) {
	handleError(err);
}

const {values: flags, positionals: input} = parsed;

if (flags.help) {
	console.log(HELP_TEXT);
	process.exit(0);
}

if (flags.version) {
	console.log(pkg.version);
	process.exit(0);
}

if (input.length !== 1) {
	handleError(new Error('You should specify a file path!'));
}

const filePath = path.resolve(process.cwd(), input[0]);

if (flags.fast) {
	console.warn('WARNING: using --fast may result in different metrics due to skipped frames');
}

speedIndex(filePath, {fastMode: flags.fast}).then(function (res) {
	if (flags.pretty) {
		displayPretty(res);
		return;
	}

	display(res);
}).catch(handleError);
