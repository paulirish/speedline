'use strict';

const js = require('@eslint/js');

module.exports = [
	{
		ignores: ['node_modules/**', 'core/node_modules/**']
	},
	js.configs.recommended,
	{
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'commonjs',
			globals: {
				Buffer: 'readonly',
				__dirname: 'readonly',
				console: 'readonly',
				module: 'readonly',
				process: 'readonly',
				require: 'readonly'
			}
		},
		rules: {
			'no-var': 'error',
			'prefer-const': 'error',
			'eqeqeq': ['error', 'always'],
			'no-unused-vars': ['error', {argsIgnorePattern: '^_'}]
		}
	}
];
