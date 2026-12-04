import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const bundleScript = fs.readFileSync(new URL('../scripts/build-controller-bundle.mjs', import.meta.url), 'utf8');
const seaScript = fs.readFileSync(new URL('../scripts/build-sea-windows.mjs', import.meta.url), 'utf8');
const server = fs.readFileSync(new URL('../src/server.js', import.meta.url), 'utf8');
const licenceLoader = fs.readFileSync(new URL('../src/licensing/license-loader.js', import.meta.url), 'utf8');
const runtimeAssets = fs.readFileSync(new URL('../src/runtime-assets.js', import.meta.url), 'utf8');
const runtimePaths = fs.readFileSync(new URL('../src/runtime-paths.js', import.meta.url), 'utf8');
const emulatorServer = fs.readFileSync(new URL('../emulator/server.js', import.meta.url), 'utf8');
const emulatorProtocols = fs.readFileSync(new URL('../emulator/protocols.js', import.meta.url), 'utf8');
const installerScript = fs.readFileSync(new URL('../installer/windows/PrintFarmController.iss', import.meta.url), 'utf8');
const installerBuildScript = fs.readFileSync(new URL('../scripts/build-installer-windows.mjs', import.meta.url), 'utf8');
const signingScript = fs.readFileSync(new URL('../scripts/sign-windows.mjs', import.meta.url), 'utf8');
const releaseScript = fs.readFileSync(new URL('../scripts/build-windows-release.mjs', import.meta.url), 'utf8');
const dockerfile = fs.readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');

test('container JavaScript builds run natively while runtime and decoder retain target architecture', () => {
  assert.match(dockerfile, /^FROM --platform=\$BUILDPLATFORM node:24\.22\.3-bookworm-slim AS builder$/m);
  assert.match(dockerfile, /^FROM node:24\.22\.3-bookworm-slim$/m);
  assert.match(dockerfile, /^FROM --platform=\$BUILDPLATFORM debian:bookworm-slim AS decoder$/m);
  assert.match(dockerfile, /ARG TARGETARCH/);
  assert.match(dockerfile, /target=linux-arm64/);
  assert.match(dockerfile, /COPY --from=decoder \/opt\/pfc-ffmpeg \.\/ffmpeg/);
  assert.doesNotMatch(dockerfile, /COPY --from=builder[^\n]*node_modules/);
});

test('production packaging scripts use Node 24, esbuild and Node SEA', () => {
  assert.equal(pkg.engines.node, '>=24.22.3');
  assert.equal(pkg.devDependencies.esbuild, '0.28.2');
  assert.equal(pkg.devDependencies.postject, '1.0.0-alpha.6');
  assert.equal(pkg.scripts['build:bundle'], 'npm run build:frontend && node scripts/build-controller-bundle.mjs');
  assert.equal(pkg.scripts['build:sea:windows'], 'node scripts/build-sea-windows.mjs');
  assert.equal(pkg.scripts['build:installer:windows'], 'npm run build:sea:windows && node scripts/build-installer-windows.mjs');
  assert.equal(pkg.scripts['sign:windows'], 'node scripts/sign-windows.mjs');
  assert.equal(pkg.scripts['release:windows'], 'node scripts/build-windows-release.mjs');
  assert.match(bundleScript, /format:'cjs'/);
  assert.match(bundleScript, /target:'node24'/);
  assert.match(bundleScript, /__PFC_VERSION__/);
  assert.match(seaScript, /--experimental-sea-config/);
  assert.match(seaScript, /NODE_SEA_BLOB/);
  assert.match(seaScript, /NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2/);
});

test('hardened Windows build embeds controller, simulator and trusted-key assets', () => {
  assert.match(seaScript, /PrintFarmController\.exe/);
  assert.match(seaScript, /assets:await embeddedAssets\(\)/);
  assert.match(seaScript, /addAssetTree\(assets, path\.join\(projectRoot, 'public'\), 'public'\)/);
  assert.match(seaScript, /'emulator\/public'/);
  assert.match(seaScript, /'emulator\/assets'/);
  assert.match(seaScript, /assets\['licensing\/trusted-public-keys\.json'\]/);
  assert.match(seaScript, /dist', 'windows-x64'/);
  assert.doesNotMatch(seaScript, /copyPortableAssets/);
  assert.doesNotMatch(seaScript, /BUILD-INFO\.txt/);
});

test('controller bundle has no top-level startup await and embeds the application version', () => {
  assert.match(server, /const bundledVersion = typeof __PFC_VERSION__ === 'string'/);
  assert.match(server, /let licenseManager = null/);
  assert.match(server, /async function startController\(\)/);
  assert.match(server, /: startController\(\)\)\.catch/);
  assert.match(server, /runLocalSecurityCommand/);
  assert.doesNotMatch(server, /const packageInfo = PACKAGE_PATH \? JSON\.parse\(await/);
  assert.doesNotMatch(runtimePaths, /import\.meta/);
});

test('packaged runtime reads UI, simulator and licence trust data through SEA assets', () => {
  assert.match(runtimeAssets, /getAsset/);
  assert.match(runtimeAssets, /trustedPublicKeys:'licensing\/trusted-public-keys\.json'/);
  assert.match(server, /publicAssetKey/);
  assert.match(server, /readRuntimeAsset/);
  assert.match(emulatorServer, /emulatorPublicAssetKey/);
  assert.match(emulatorServer, /readRuntimeAsset/);
  assert.match(emulatorProtocols, /runtimeAssetKeys\.emulatorTestFrame/);
  assert.match(emulatorProtocols, /runtimeAssetKeys\.emulatorX1cFrame/);
  assert.match(emulatorProtocols, /runtimeAssetKeys\.emulatorBambuKey/);
  assert.match(emulatorProtocols, /runtimeAssetKeys\.emulatorBambuCert/);
  assert.match(licenceLoader, /readRuntimeTextAsset/);
  assert.match(licenceLoader, /runtimeAssetKeys\.trustedPublicKeys/);
  assert.doesNotMatch(licenceLoader, /new URL\('\.\/trusted-public-keys\.json', import\.meta\.url\)/);
});


test('Windows installer restricts persistent data to the selected account and preserves protected program files', () => {
  assert.match(installerScript, /DefaultDirName=\{autopf\}\\Print Farm Controller/);
  assert.match(installerScript, /PrivilegesRequired=admin/);
  assert.doesNotMatch(installerScript, /users-modify/);
  assert.match(installerScript, /windows-data-permissions\.ps1/);
  assert.match(installerScript, /controller-owner\.sid/);
  assert.match(installerScript, /ControllerAccount/);
  assert.match(installerScript, /ssPostInstall/);
  assert.match(installerScript, /RaiseException/);
  assert.match(bundleScript, /__PFC_WINDOWS_ACL_SCRIPT__/);
  assert.match(bundleScript, /windows-data-permissions\.ps1/);
  assert.match(installerScript, /Source: "\.\.\\\.\.\\dist\\windows-x64\\\{#MyAppExeName\}"/);
  assert.doesNotMatch(installerScript, /Permissions: users-modify.*MyAppExeName/);
  assert.match(installerBuildScript, /Inno Setup 7/);
  assert.match(installerBuildScript, /Inno Setup 6/);
  assert.ok(installerBuildScript.indexOf("'Inno Setup 7'") < installerBuildScript.indexOf("'Inno Setup 6'"));
  assert.match(installerBuildScript, /PrintFarmController-Setup-v/);
});

test('production builds embed Google and Microsoft OAuth config without committing credential values', () => {
  assert.match(bundleScript, /PFC_GOOGLE_CLIENT_ID/);
  assert.match(bundleScript, /PFC_GOOGLE_CLIENT_SECRET/);
  assert.match(bundleScript, /__PFC_GOOGLE_CLIENT_ID__/);
  assert.match(bundleScript, /__PFC_GOOGLE_CLIENT_SECRET__/);
  assert.match(server, /typeof __PFC_GOOGLE_CLIENT_ID__ === 'string'/);
  assert.match(server, /builtInClientId:bundledGoogleClientId/);
  assert.match(bundleScript, /PFC_MICROSOFT_CLIENT_ID/);
  assert.match(bundleScript, /__PFC_MICROSOFT_CLIENT_ID__/);
  assert.match(server, /typeof __PFC_MICROSOFT_CLIENT_ID__ === 'string'/);
  assert.match(server, /builtInClientId:bundledMicrosoftClientId/);

  assert.match(dockerfile, /--mount=type=secret,id=pfc_google_client_id/);
  assert.match(dockerfile, /--mount=type=secret,id=pfc_google_client_secret/);
  assert.match(dockerfile, /--mount=type=secret,id=pfc_microsoft_client_id/);
  assert.match(dockerfile, /CMD \["node", "build\/controller\.cjs"\]/);
  assert.doesNotMatch(dockerfile, /(?:ARG|ENV)\s+PFC_GOOGLE_CLIENT_ID/);
  assert.doesNotMatch(dockerfile, /(?:ARG|ENV)\s+PFC_GOOGLE_CLIENT_SECRET/);
  assert.doesNotMatch(dockerfile, /(?:ARG|ENV)\s+PFC_MICROSOFT_CLIENT_ID/);

});

test('Windows release signing occurs after SEA injection and before installer compilation', () => {
  assert.match(signingScript, /'sign'/);
  assert.match(signingScript, /'\/fd', 'SHA256'/);
  assert.match(signingScript, /'\/tr', timestampUrl/);
  assert.match(signingScript, /'verify', '\/pa', '\/v'/);
  assert.match(signingScript, /PFC_SIGN_CERT_SHA1/);
  assert.match(signingScript, /PFC_SIGN_PFX/);
  const seaBuild = releaseScript.indexOf("build-sea-windows.mjs");
  const exeSign = releaseScript.indexOf("sign-windows.mjs', [portableExe]");
  const installerBuild = releaseScript.indexOf("build-installer-windows.mjs");
  const installerSign = releaseScript.indexOf("sign-windows.mjs', [installerExe]");
  assert.ok(seaBuild >= 0 && exeSign > seaBuild && installerBuild > exeSign && installerSign > installerBuild);
});
