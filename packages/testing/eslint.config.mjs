import baseConfig from '@open-tomato/eslint-config';
import reactConfig from '@open-tomato/eslint-config/react';

/** Package leaf: `eslint .` from this folder lints the package alone. */
export default [
  ...baseConfig,
  ...reactConfig,
];
