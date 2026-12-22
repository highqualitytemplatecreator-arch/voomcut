import fs from 'fs';
import path from 'path';
import {Resvg} from '@resvg/resvg-js';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const resourcesDir = path.join(root, 'resources');
fs.mkdirSync(publicDir, {recursive: true});
fs.mkdirSync(resourcesDir, {recursive: true});

const iconSvg = fs.readFileSync(path.join(publicDir, 'icon.svg'), 'utf8');
const maskableSvg = fs.readFileSync(path.join(publicDir, 'icon-maskable.svg'), 'utf8');

function renderPng(svg, width, outPath) {
  const resvg = new Resvg(svg, {
    fitTo: {mode: 'width', value: width},
  });
  const pngData = resvg.render();
  fs.writeFileSync(outPath, pngData.asPng());
  console.log(`Generated ${path.relative(root, outPath)} (${width}x${width})`);
}

// PWA standard icons
renderPng(iconSvg, 32, path.join(publicDir, 'favicon-32x32.png'));
renderPng(iconSvg, 192, path.join(publicDir, 'pwa-192x192.png'));
renderPng(iconSvg, 512, path.join(publicDir, 'pwa-512x512.png'));

// Maskable & Apple Touch Icons (full-bleed safe-zone)
renderPng(maskableSvg, 512, path.join(publicDir, 'pwa-maskable-512x512.png'));
renderPng(maskableSvg, 180, path.join(publicDir, 'apple-touch-icon.png'));

// Capacitor 1024x1024 master assets
renderPng(maskableSvg, 1024, path.join(resourcesDir, 'icon.png'));
renderPng(iconSvg, 1024, path.join(resourcesDir, 'icon-only.png'));

// Android native mipmap icons (if android/ project exists)
const androidResDir = path.join(root, 'android', 'app', 'src', 'main', 'res');
if (fs.existsSync(androidResDir)) {
  const androidSizes = [
    {folder: 'mipmap-mdpi', launcher: 48, foreground: 108},
    {folder: 'mipmap-hdpi', launcher: 72, foreground: 162},
    {folder: 'mipmap-xhdpi', launcher: 96, foreground: 216},
    {folder: 'mipmap-xxhdpi', launcher: 144, foreground: 324},
    {folder: 'mipmap-xxxhdpi', launcher: 192, foreground: 432},
  ];
  for (const {folder, launcher, foreground} of androidSizes) {
    const dir = path.join(androidResDir, folder);
    if (fs.existsSync(dir)) {
      renderPng(iconSvg, launcher, path.join(dir, 'ic_launcher.png'));
      renderPng(maskableSvg, launcher, path.join(dir, 'ic_launcher_round.png'));
      renderPng(maskableSvg, foreground, path.join(dir, 'ic_launcher_foreground.png'));
    }
  }
}

// iOS native AppIcon (if ios/ project exists)
const iosAppIconPath = path.join(
  root,
  'ios',
  'App',
  'App',
  'Assets.xcassets',
  'AppIcon.appiconset',
  'AppIcon-512@2x.png'
);
if (fs.existsSync(path.dirname(iosAppIconPath))) {
  renderPng(maskableSvg, 1024, iosAppIconPath);
}
