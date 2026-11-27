/**
 * Static privacy scan (PV-02, static half): cycle source files may not import the backend, the
 * Coach, Supabase, analytics or notifications, may not call fetch, and may not log.
 */
import fs from 'fs';
import path from 'path';

const CYCLE_DIR = path.join(__dirname, '..', 'features', 'cycle');
const FORBIDDEN_IMPORTS = [/@\/services/, /supabase/i, /features\/coach/, /analytics/i, /expo-notifications/, /@\/features\/(calendar|home|couple)/];
const FORBIDDEN_CALLS = [/\bfetch\s*\(/, /XMLHttpRequest/, /console\.(log|info|warn|error|debug)/, /WebSocket/];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe('cycle privacy boundary', () => {
  const sources = files(CYCLE_DIR).filter((f) => /\.(ts|tsx)$/.test(f));
  test('there are cycle sources to scan', () => expect(sources.length).toBeGreaterThan(4));
  test.each(sources.map((f) => [path.relative(CYCLE_DIR, f), f]))('%s has no network, backend or logging path', (_name, file) => {
    const text = fs.readFileSync(file, 'utf8');
    const imports = [...text.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
    for (const imp of imports) for (const re of FORBIDDEN_IMPORTS) expect({ file: _name, imp, bad: re.test(imp) }).toEqual({ file: _name, imp, bad: false });
    for (const re of FORBIDDEN_CALLS) expect({ file: _name, call: re.source, found: re.test(text) }).toEqual({ file: _name, call: re.source, found: false });
  });

  test('the app backend never references cycle modules', () => {
    const servicesDir = path.join(__dirname, '..', 'services');
    if (!fs.existsSync(servicesDir)) return;
    for (const f of files(servicesDir)) {
      expect({ f, hit: /features\/cycle/.test(fs.readFileSync(f, 'utf8')) }).toEqual({ f, hit: false });
    }
  });

  test('the Coach screen and AI gateway never reference cycle data', () => {
    const roots = [path.join(__dirname, '..', 'app', '(tabs)', 'coach'), path.join(__dirname, '..', '..', 'supabase', 'functions')];
    for (const root of roots) {
      for (const f of files(root).filter((x) => /\.(ts|tsx)$/.test(x))) {
        const text = fs.readFileSync(f, 'utf8');
        expect({ f, hit: /features\/cycle|useCycle|cycle\/store/.test(text) }).toEqual({ f, hit: false });
      }
    }
  });
});
