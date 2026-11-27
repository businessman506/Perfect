// Database and row-level-security tests. They need a local PostgreSQL server;
// see supabase/tests/README.md. Run with `npm run test:db`.
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/supabase/tests/**/*.test.js'],
};
