// Tek komutla imzali release Android APK + AAB derler (istege bagli --bump ile surum artirir).
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const gradleFile = path.join(root, 'android', 'app', 'build.gradle');
const releasesDir = path.join(root, 'releases');
const bump = process.argv.includes('--bump');

if (!fs.existsSync(gradleFile)) {
  console.error('android/app/build.gradle not found. Run `npx cap add android` first.');
  process.exit(1);
}

let gradle = fs.readFileSync(gradleFile, 'utf8');
let code = Number((gradle.match(/versionCode\s+(\d+)/) || [])[1] || 1);
let name = (gradle.match(/versionName\s+"([^"]+)"/) || [])[1] || '1.0.0';

if (bump) {
  code += 1;
  const parts = name.split('.').map((n) => Number(n) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  name = parts.join('.');
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${code}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${name}"`);
  fs.writeFileSync(gradleFile, gradle, 'utf8');

  const pkgPath = path.join(root, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = name;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log(`Version bumped: ${name} (code ${code})`);
} else {
  console.log(`Building version: ${name} (code ${code})`);
}

const env = { ...process.env };
const jdk21Candidates = [
  process.env.USERPROFILE && path.join(process.env.USERPROFILE, '.jdks', 'jbr-21.0.11'),
  'C:\\Program Files\\Eclipse Adoptium\\jdk-21',
  'C:\\Program Files\\Java\\jdk-21',
].filter(Boolean);
const foundJdk21 = jdk21Candidates.find((p) => fs.existsSync(path.join(p, 'bin', 'java.exe')));
if (foundJdk21) {
  env.JAVA_HOME = foundJdk21;
  env.PATH = `${path.join(foundJdk21, 'bin')}${path.delimiter}${env.PATH || ''}`;
} else if (!env.JAVA_HOME && fs.existsSync('C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.21.9-hotspot')) {
  env.JAVA_HOME = 'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.21.9-hotspot';
}
if (!env.ANDROID_HOME && process.env.LOCALAPPDATA) {
  env.ANDROID_HOME = path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk');
}

execSync('npm run build', { cwd: root, stdio: 'inherit', env });
execSync('npx cap sync android', { cwd: root, stdio: 'inherit', env });
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
execSync(`${gradlew} assembleRelease bundleRelease`, { cwd: path.join(root, 'android'), stdio: 'inherit', env });

fs.mkdirSync(releasesDir, { recursive: true });
const apkSrc = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const aabSrc = path.join(root, 'android', 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
const apkDst = path.join(releasesDir, 'hitline-release.apk');
const aabDst = path.join(releasesDir, 'hitline-release.aab');

fs.copyFileSync(apkSrc, apkDst);
fs.copyFileSync(aabSrc, aabDst);
console.log(`\nReady:\n  APK: ${apkDst}\n  AAB: ${aabDst}\n  Version: ${name} (code ${code})`);
